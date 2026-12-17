#include "comerit/invoice_summary.hpp"

#include <nlohmann/json.hpp>

#include <cstdint>
#include <stdexcept>

namespace comerit {
namespace {

using nlohmann::json;

struct Totals {
    std::int64_t minutes = 0;
    std::int64_t amount = 0;
    std::int64_t entries = 0;
    std::int64_t unallocated = 0;

    void add(const Totals& other)
    {
        minutes += other.minutes;
        amount += other.amount;
        entries += other.entries;
        unallocated += other.unallocated;
    }

    void write_to(json& target) const
    {
        target["minutes"] = minutes;
        target["billableAmountOre"] = amount;
        target["entryCount"] = entries;
        target["unallocatedCount"] = unallocated;
    }
};

} // namespace

json invoice_summary(Database& db, const std::string& month)
{
    if (month.size() != 7 || month[4] != '-' ||
        month.substr(0, 4).find_first_not_of("0123456789") != std::string::npos ||
        month.substr(5).find_first_not_of("0123456789") != std::string::npos ||
        month.starts_with("0000") || month.substr(5) < "01" || month.substr(5) > "12") {
        throw std::invalid_argument("Choose a valid billing month in YYYY-MM format.");
    }

    // A week belongs to its Monday's month. Sum the stored amounts, already
    // rounded per entry, even when consultants have different hourly rates.
    const auto rows = db.query(R"(
        SELECT a.id, a.name, a.customer_name, t.course_id, COALESCE(c.name, 'Unallocated'),
               SUM(t.minutes), SUM(t.billable_amount_ore), COUNT(*)
        FROM assignment_time_entries t
        JOIN assignments a ON a.id = t.assignment_id
        LEFT JOIN courses c ON c.id = t.course_id
        WHERE t.week_start >= $1::date AND t.week_start < $1::date + INTERVAL '1 month'
        GROUP BY a.id, t.course_id, c.name
        ORDER BY a.id, c.name, t.course_id
    )", {month + "-01"});

    json report = {{"month", month}, {"assignments", json::array()}};
    auto& assignments = report["assignments"];
    Totals monthly, subtotal;
    for (int row = 0; row < PQntuples(rows.get()); ++row) {
        const auto value = [&](int column) { return PQgetvalue(rows.get(), row, column); };
        const auto assignment_id = std::stoll(value(0));
        if (assignments.empty() || assignments.back()["id"] != assignment_id) {
            subtotal = {};
            assignments.push_back({
                {"id", assignment_id}, {"name", value(1)}, {"customerName", value(2)},
                {"courses", json::array()}
            });
        }
        const bool pending = PQgetisnull(rows.get(), row, 3);
        const auto count = std::stoll(value(7));
        const Totals course{std::stoll(value(5)), std::stoll(value(6)), count, pending ? count : 0};
        json line = {{"id", pending ? json(nullptr) : json(std::stoll(value(3)))}, {"name", value(4)}};
        course.write_to(line);
        assignments.back()["courses"].push_back(std::move(line));

        // Each course contributes once to both totals. Never add a subtotal again.
        subtotal.add(course);
        subtotal.write_to(assignments.back());
        monthly.add(course);
    }
    monthly.write_to(report);
    return report;
}

} // namespace comerit
