#include "comerit/budget.hpp"
#include "comerit/database.hpp"
#include "comerit/invoice_summary.hpp"

#include <httplib.h>
#include <nlohmann/json.hpp>

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cstdint>
#include <exception>
#include <iostream>
#include <string>
#include <unordered_map>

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
        throw std::invalid_argument("Names must be text.");
    }
    auto text = input[field].get<std::string>();
    const auto not_space = [](unsigned char ch) { return !std::isspace(ch); };
    text.erase(text.begin(), std::find_if(text.begin(), text.end(), not_space));
    text.erase(std::find_if(text.rbegin(), text.rend(), not_space).base(), text.end());
    if (text.empty() || text.size() > limit ||
        std::any_of(text.begin(), text.end(), [](unsigned char ch) { return ch < 32; })) {
        throw std::invalid_argument("Names must not be empty, too long or contain control characters.");
    }
    return text;
}

std::int64_t required_positive_integer(const json& input, const char* field, std::int64_t maximum)
{
    if (!input.contains(field) || !input[field].is_number_integer()) {
        throw std::invalid_argument(std::string(field) + " must be a whole number.");
    }
    if (input[field].is_number_unsigned() &&
        input[field].get<std::uint64_t>() > static_cast<std::uint64_t>(maximum)) {
        throw std::invalid_argument(std::string(field) + " exceeds the allowed maximum.");
    }
    const auto value = input[field].get<std::int64_t>();
    if (value <= 0 || value > maximum) {
        throw std::invalid_argument(std::string(field) + " must be between 1 and " + std::to_string(maximum) + ".");
    }
    return value;
}

std::string required_id(const json& input, const char* field)
{
    // Keep numeric IDs exactly representable in the browser.
    constexpr auto max_id = 9'007'199'254'740'991LL;
    try {
        return std::to_string(required_positive_integer(input, field, max_id));
    } catch (const std::invalid_argument&) {
        throw std::invalid_argument(std::string("Invalid ") + field + ".");
    }
}

std::int64_t integer(PGresult* result, int row, int column)
{
    return std::stoll(PQgetvalue(result, row, column));
}

std::string required_monday(const json& input)
{
    using namespace std::chrono;
    if (!input.contains("weekStart") || !input["weekStart"].is_string()) {
        throw std::invalid_argument("Choose a reporting week.");
    }
    const auto value = input["weekStart"].get<std::string>();
    if (value.size() != 10 || value[4] != '-' || value[7] != '-' ||
        value.find_first_not_of("0123456789-") != std::string::npos ||
        std::count(value.begin(), value.end(), '-') != 2) {
        throw std::invalid_argument("Use YYYY-MM-DD for the start of the week.");
    }
    const auto date = year{std::stoi(value.substr(0, 4))}
                    / std::stoi(value.substr(5, 2)) / std::stoi(value.substr(8, 2));
    if (!date.ok() || date.year() < year{1} || weekday{sys_days{date}} != Monday) {
        throw std::invalid_argument("The week must start on a valid Monday.");
    }
    return value;
}

void report_time(const json& input, const httplib::Request&, httplib::Response& response)
{
    const auto course = required_id(input, "courseId");
    const auto week = required_monday(input);
    constexpr std::int64_t minutes_per_week = 7 * 24 * 60;
    const auto minutes = required_positive_integer(input, "minutes", minutes_per_week);
    const auto rate = required_positive_integer(input, "hourlyRateOre", 10'000'000);
    if (minutes % 15 != 0) {
        throw std::invalid_argument("Enter hours in increments of 0.25.");
    }
    if (input.contains("consultantId") == input.contains("consultantName")) {
        throw std::invalid_argument("Select a consultant or enter a new name.");
    }
    const bool by_name = input.contains("consultantName");
    const auto person = by_name ? required_text(input, "consultantName", 160)
                                : required_id(input, "consultantId");

    comerit::Database db;
    db.query("BEGIN");
    const auto reject = [&](int status, const char* message) {
        db.query("ROLLBACK");
        reply(response, status, {{"error", message}});
    };
    const auto selected = db.query("SELECT id FROM courses WHERE id = $1::bigint FOR KEY SHARE", {course});
    if (!PQntuples(selected.get())) {
        return reject(404, "Course not found. Refresh the page and try again.");
    }
    // Two simultaneous first reports under a new name must use the same person.
    if (by_name) {
        db.query("SELECT pg_advisory_xact_lock(42, hashtext(lower($1)))", {person});
    }
    // Hold the consultant row through both the weekly check and the insert.
    auto consultant = by_name
        ? db.query("SELECT id, name FROM consultants WHERE lower(trim(name)) = lower($1) FOR UPDATE", {person})
        : db.query("SELECT id, name FROM consultants WHERE id = $1::bigint FOR UPDATE", {person});
    if (PQntuples(consultant.get()) > 1) {
        return reject(409, "Several consultants share this name. Select one from the list.");
    }
    if (!PQntuples(consultant.get())) {
        if (!by_name) return reject(404, "Consultant not found.");
        consultant = db.query("INSERT INTO consultants(name) VALUES ($1) RETURNING id, name", {person});
    }
    const auto person_id = integer(consultant.get(), 0, 0);
    const auto id = std::to_string(person_id);
    const auto existing = db.query(R"(
        SELECT COUNT(*) FILTER (WHERE course_id = $1::bigint), COALESCE(SUM(minutes), 0)
        FROM time_entries WHERE consultant_id = $2::bigint AND week_start = $3::date
    )", {course, id, week});
    if (integer(existing.get(), 0, 0) != 0) {
        return reject(409, "This consultant already has a report for this course and week. Check Time entries.");
    }
    if (integer(existing.get(), 0, 1) + minutes > minutes_per_week) {
        return reject(409, "This consultant's total across all courses would exceed 168 hours this week.");
    }
    const auto saved = db.query(R"(
        INSERT INTO time_entries (course_id, consultant_id, week_start, minutes, hourly_rate_ore)
        VALUES ($1::bigint, $2::bigint, $3::date, $4::bigint, $5::bigint)
        RETURNING id, course_id, billable_amount_ore
    )", {course, id, week, std::to_string(minutes), std::to_string(rate)});
    db.query("COMMIT");
    reply(response, 201, {
        {"id", integer(saved.get(), 0, 0)}, {"courseId", integer(saved.get(), 0, 1)},
        {"consultantId", person_id}, {"consultantName", PQgetvalue(consultant.get(), 0, 1)},
        {"weekStart", week}, {"minutes", minutes}, {"hourlyRateOre", rate},
        {"billableAmountOre", integer(saved.get(), 0, 2)}
    });
}

// The first six columns have the same meaning for assignments and courses.
json budget_from_row(PGresult* result, int row)
{
    const auto agreed_minutes = integer(result, row, 2);
    const auto agreed_ore = integer(result, row, 3);
    const auto used_minutes = integer(result, row, 4);
    const auto used_ore = integer(result, row, 5);
    const auto budget = comerit::calculate_budget(agreed_minutes, agreed_ore, used_minutes, used_ore);
    return {
        {"id", integer(result, row, 0)}, {"name", PQgetvalue(result, row, 1)},
        {"agreedMinutes", agreed_minutes}, {"agreedAmountOre", agreed_ore},
        {"usedMinutes", used_minutes}, {"usedAmountOre", used_ore},
        {"remainingMinutes", budget.remaining_minutes}, {"remainingAmountOre", budget.remaining_amount_ore},
        {"hourPercentage", budget.hour_percentage}, {"amountPercentage", budget.amount_percentage},
        {"warningLevel", budget.warning_level}
    };
}

json assignment_from_row(PGresult* result, int row)
{
    auto assignment = budget_from_row(result, row);
    assignment["customerName"] = PQgetvalue(result, row, 6);
    assignment["courses"] = json::array();
    assignment["timeEntries"] = json::array();
    return assignment;
}

json course_from_row(PGresult* result, int row)
{
    auto course = budget_from_row(result, row);
    course["assignmentId"] = integer(result, row, 6);
    return course;
}

json overview(comerit::Database& db)
{
    // One consistent snapshot even if someone allocates a time entry during this request.
    db.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const auto assignments = db.query(R"(
        SELECT a.id, a.name, a.agreed_minutes, a.agreed_amount_ore,
               COALESCE(SUM(t.minutes), 0), COALESCE(SUM(t.billable_amount_ore), 0), a.customer_name
        FROM assignments a LEFT JOIN assignment_time_entries t ON t.assignment_id = a.id
        GROUP BY a.id ORDER BY a.id
    )");
    const auto courses = db.query(R"(
        SELECT c.id, c.name, c.agreed_minutes, c.agreed_amount_ore,
               COALESCE(SUM(t.minutes), 0), COALESCE(SUM(t.billable_amount_ore), 0), c.assignment_id
        FROM courses c LEFT JOIN time_entries t ON t.course_id = c.id
        GROUP BY c.id ORDER BY c.assignment_id, c.name, c.id
    )");
    const auto entries = db.query(R"(
        SELECT t.assignment_id, t.id, t.course_id, person.name, t.week_start,
               t.minutes, t.hourly_rate_ore, t.billable_amount_ore, t.consultant_id
        FROM assignment_time_entries t JOIN consultants person ON person.id = t.consultant_id
        ORDER BY t.assignment_id, t.week_start DESC, t.id DESC
    )");
    db.query("COMMIT");

    // Group the results after summing, so adding a course never multiplies hours.
    json result = json::array();
    std::unordered_map<std::int64_t, std::size_t> position;
    for (int row = 0; row < PQntuples(assignments.get()); ++row) {
        position[integer(assignments.get(), row, 0)] = result.size();
        result.push_back(assignment_from_row(assignments.get(), row));
    }
    for (int row = 0; row < PQntuples(courses.get()); ++row) {
        auto& parent = result.at(position.at(integer(courses.get(), row, 6)));
        parent["courses"].push_back(course_from_row(courses.get(), row));
    }
    for (int row = 0; row < PQntuples(entries.get()); ++row) {
        auto* data = entries.get();
        auto& parent = result.at(position.at(integer(data, row, 0)));
        parent["timeEntries"].push_back({
            {"id", integer(data, row, 1)},
            {"courseId", PQgetisnull(data, row, 2) ? json(nullptr) : json(integer(data, row, 2))},
            {"consultantId", integer(data, row, 8)}, {"consultantName", PQgetvalue(data, row, 3)},
            {"weekStart", PQgetvalue(data, row, 4)},
            {"minutes", integer(data, row, 5)}, {"hourlyRateOre", integer(data, row, 6)},
            {"billableAmountOre", integer(data, row, 7)}
        });
    }
    return result;
}

template <typename Handler>
auto with_json(Handler handler)
{
    return [handler](const httplib::Request& request, httplib::Response& response) {
        if (request.get_header_value("Content-Type").find("application/json") != 0) {
            reply(response, 415, {{"error", "Use Content-Type application/json."}});
            return;
        }
        const auto input = json::parse(request.body, nullptr, false);
        if (!input.is_object()) {
            throw std::invalid_argument("The request must contain a valid JSON object.");
        }
        handler(input, request, response);
    };
}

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
            reply(response, 200, {{"status", "ok"}, {"database", "connected"}, {"stage", "04-invoice-summary"}});
        }));

        server.Get("/api/assignments", handle([](const auto&, auto& response) {
            comerit::Database db;
            reply(response, 200, overview(db));
        }));

        server.Get("/api/invoice-summary", handle([](const httplib::Request& request, auto& response) {
            if (request.get_param_value_count("month") != 1) {
                throw std::invalid_argument("Choose one billing month in YYYY-MM format.");
            }
            comerit::Database db;
            reply(response, 200, comerit::invoice_summary(db, request.get_param_value("month")));
        }));

        server.Get("/api/consultants", handle([](const auto&, auto& response) {
            comerit::Database db;
            const auto people = db.query("SELECT id, name FROM consultants ORDER BY lower(name), id");
            auto result = json::array();
            for (int row = 0; row < PQntuples(people.get()); ++row) {
                result.push_back({{"id", integer(people.get(), row, 0)}, {"name", PQgetvalue(people.get(), row, 1)}});
            }
            reply(response, 200, result);
        }));

        server.Post("/api/time-entries", handle(with_json(report_time)));

        server.Post("/api/assignments", handle(with_json([](const json& input, const auto&, auto& response) {
            const auto name = required_text(input, "name", 160);
            const auto customer = required_text(input, "customerName", 240);
            const auto minutes = required_positive_integer(input, "agreedMinutes", comerit::max_agreed_minutes);
            const auto ore = required_positive_integer(input, "agreedAmountOre", comerit::max_agreed_amount_ore);

            comerit::Database db;
            const auto inserted = db.query(R"(
                INSERT INTO assignments(name, customer_name, agreed_minutes, agreed_amount_ore)
                VALUES ($1, $2, $3::bigint, $4::bigint)
                RETURNING id, name, agreed_minutes, agreed_amount_ore, 0, 0, customer_name
            )", {name, customer, std::to_string(minutes), std::to_string(ore)});
            reply(response, 201, assignment_from_row(inserted.get(), 0));
        })));

        server.Post("/api/courses", handle(with_json([](const json& input, const auto&, auto& response) {
            const auto parent = required_id(input, "assignmentId");
            const auto name = required_text(input, "name", 160);
            const auto minutes = required_positive_integer(input, "agreedMinutes", comerit::max_agreed_minutes);
            const auto ore = required_positive_integer(input, "agreedAmountOre", comerit::max_agreed_amount_ore);

            comerit::Database db;
            const auto inserted = db.query(R"(
                INSERT INTO courses(assignment_id, name, agreed_minutes, agreed_amount_ore)
                SELECT id, $2, $3::bigint, $4::bigint FROM assignments WHERE id = $1::bigint
                ON CONFLICT DO NOTHING
                RETURNING id, name, agreed_minutes, agreed_amount_ore, 0, 0, assignment_id
            )", {parent, name, std::to_string(minutes), std::to_string(ore)});
            if (PQntuples(inserted.get()) == 0) {
                const auto existing = db.query("SELECT id FROM assignments WHERE id = $1::bigint", {parent});
                if (PQntuples(existing.get()) == 0) {
                    reply(response, 404, {{"error", "Assignment not found."}});
                } else {
                    reply(response, 409, {{"error", "This assignment already has a course with that name."}});
                }
                return;
            }
            reply(response, 201, course_from_row(inserted.get(), 0));
        })));

        server.Post(R"(/api/time-entries/([1-9][0-9]{0,17})/allocate)", handle(with_json(
            [](const json& input, const httplib::Request& request, auto& response) {
                const auto entry = request.matches[1].str();
                const auto course = required_id(input, "courseId");

                // Recheck the assignment and pending state in the same statement as the update.
                comerit::Database db;
                const auto updated = db.query(R"(
                    UPDATE time_entries t SET course_id = c.id, legacy_assignment_id = NULL
                    FROM courses c
                    WHERE t.id = $1::bigint AND t.course_id IS NULL
                      AND c.id = $2::bigint AND c.assignment_id = t.legacy_assignment_id
                    RETURNING t.id, t.course_id
                )", {entry, course});
                if (PQntuples(updated.get()) == 0) {
                    reply(response, 409, {{"error", "Select an unallocated entry and a course from the same assignment."}});
                    return;
                }
                reply(response, 200, {{"id", integer(updated.get(), 0, 0)},
                                      {"courseId", integer(updated.get(), 0, 1)}});
            })));

        server.set_error_handler([](const auto&, auto& response) {
            if (response.body.empty()) {
                reply(response, response.status, {{"error", "The request could not be handled."}});
            }
        });

        std::cout << "Starting the Comerit C++ API on port 8080.\n" << std::flush;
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
