#include "comerit/budget.hpp"
#include "comerit/database.hpp"

#include <httplib.h>
#include <nlohmann/json.hpp>

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <exception>
#include <iostream>
#include <limits>
#include <string>

using nlohmann::json;

namespace {

void reply(httplib::Response& response, int status, const json& body)
{
    response.status = status;
    response.set_content(body.dump(), "application/json; charset=utf-8");
    response.set_header("Cache-Control", "no-store");
    response.set_header("X-Content-Type-Options", "nosniff");
}

std::string required_text(const json& input, const char* field, std::size_t limit)
{
    if (!input.contains(field) || !input[field].is_string()) {
        throw std::invalid_argument("The assignment name and customer name must be text.");
    }
    auto text = input[field].get<std::string>();
    const auto not_space = [](unsigned char ch) { return !std::isspace(ch); };
    text.erase(text.begin(), std::find_if(text.begin(), text.end(), not_space));
    text.erase(std::find_if(text.rbegin(), text.rend(), not_space).base(), text.end());
    if (text.empty() || text.size() > limit ||
        std::any_of(text.begin(), text.end(), [](unsigned char ch) { return ch < 32; })) {
        throw std::invalid_argument("Assignment and customer names must not be empty, too long or contain control characters.");
    }
    return text;
}

std::int64_t required_positive_integer(const json& input, const char* field, std::int64_t maximum)
{
    if (!input.contains(field) || !input[field].is_number_integer()) {
        throw std::invalid_argument("Time and money budgets must be integers in minutes and ore (SEK minor units).");
    }
    if (input[field].is_number_unsigned() &&
        input[field].get<std::uint64_t>() > static_cast<std::uint64_t>(maximum)) {
        throw std::invalid_argument("The time or money budget exceeds the allowed maximum.");
    }
    const auto value = input[field].get<std::int64_t>();
    if (value <= 0 || value > maximum) {
        throw std::invalid_argument("Time and money budgets must be greater than zero and within the allowed limits.");
    }
    return value;
}

json assignment_from_row(PGresult* result, int row)
{
    const auto integer = [result, row](int column) {
        return std::stoll(PQgetvalue(result, row, column));
    };
    const auto agreed_minutes = integer(3);
    const auto agreed_ore = integer(4);
    const auto used_minutes = integer(5);
    const auto used_ore = integer(6);
    const auto budget = comerit::calculate_budget(agreed_minutes, agreed_ore, used_minutes, used_ore);
    return {
        {"id", integer(0)}, {"name", PQgetvalue(result, row, 1)},
        {"customerName", PQgetvalue(result, row, 2)},
        {"agreedMinutes", agreed_minutes}, {"agreedAmountOre", agreed_ore},
        {"usedMinutes", used_minutes}, {"usedAmountOre", used_ore},
        {"remainingMinutes", budget.remaining_minutes}, {"remainingAmountOre", budget.remaining_amount_ore},
        {"hourPercentage", budget.hour_percentage}, {"amountPercentage", budget.amount_percentage},
        {"warningLevel", budget.warning_level}
    };
}

const std::string assignment_query =
    "SELECT a.id, a.name, a.customer_name, a.agreed_minutes, a.agreed_amount_ore, "
    "COALESCE(SUM(t.minutes), 0)::bigint, COALESCE(SUM(t.billable_amount_ore), 0)::bigint "
    "FROM assignments a LEFT JOIN time_entries t ON t.assignment_id = a.id ";

template <typename Handler>
auto handle(Handler handler)
{
    return [handler](const httplib::Request& request, httplib::Response& response) {
        try {
            handler(request, response);
        } catch (const std::invalid_argument& error) {
            reply(response, 400, {{"error", error.what()}});
        } catch (const comerit::DatabaseError&) {
            std::cerr << "A database request failed.\n";
            reply(response, 503, {{"error", "The database is unavailable. Please try again shortly."}});
        } catch (const std::exception&) {
            std::cerr << "An unexpected server error occurred.\n";
            reply(response, 500, {{"error", "An unexpected error occurred."}});
        }
    };
}

} // namespace

int main()
{
    try {
        comerit::apply_migrations();

        httplib::Server server;
        server.set_payload_max_length(16 * 1024);
        server.set_read_timeout(10, 0);
        server.set_write_timeout(10, 0);

        server.Get("/api/health", handle([](const auto&, auto& response) {
            comerit::Database db;
            db.query("SELECT 1");
            reply(response, 200, {{"status", "ok"}, {"database", "connected"}, {"stage", "01-assignments"}});
        }));

        server.Get("/api/assignments", handle([](const auto&, auto& response) {
            // Each HTTP request gets its own connection. Threads do not share a PGconn.
            comerit::Database db;
            const auto result = db.query(assignment_query + "GROUP BY a.id ORDER BY a.id");
            auto assignments = json::array();
            for (int row = 0; row < PQntuples(result.get()); ++row) {
                assignments.push_back(assignment_from_row(result.get(), row));
            }
            reply(response, 200, assignments);
        }));

        server.Post("/api/assignments", handle([](const auto& request, auto& response) {
            if (request.get_header_value("Content-Type").find("application/json") != 0) {
                reply(response, 415, {{"error", "Use Content-Type application/json."}});
                return;
            }
            const auto input = json::parse(request.body, nullptr, false);
            if (input.is_discarded() || !input.is_object()) {
                throw std::invalid_argument("The request must contain a valid JSON object.");
            }
            const auto name = required_text(input, "name", 160);
            const auto customer = required_text(input, "customerName", 240);
            const auto minutes = required_positive_integer(input, "agreedMinutes", comerit::max_agreed_minutes);
            const auto ore = required_positive_integer(input, "agreedAmountOre", comerit::max_agreed_amount_ore);

            comerit::Database db;
            // Values are passed separately from the SQL statement, never concatenated into it.
            const auto inserted = db.query(
                "INSERT INTO assignments(name, customer_name, agreed_minutes, agreed_amount_ore) "
                "VALUES ($1, $2, $3::bigint, $4::bigint) RETURNING id",
                {name, customer, std::to_string(minutes), std::to_string(ore)});
            const auto result = db.query(
                assignment_query + "WHERE a.id = $1::bigint GROUP BY a.id",
                {PQgetvalue(inserted.get(), 0, 0)});
            reply(response, 201, assignment_from_row(result.get(), 0));
        }));

        server.set_error_handler([](const auto&, auto& response) {
            if (response.body.empty()) {
                reply(response, response.status, {{"error", "The request could not be handled."}});
            }
        });

        std::cout << "Starting the Comerit C++ API on port 8080. Milestone 1: assignments.\n" << std::flush;
        if (!server.listen("0.0.0.0", 8080)) {
            std::cerr << "Could not start the HTTP server.\n";
            return 1;
        }
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Startup failed: " << error.what() << '\n';
        return 1;
    }
}
