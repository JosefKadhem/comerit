#pragma once

#include <cstdint>
#include <stdexcept>
#include <string>

namespace comerit {

// Calculations use integers: minutes for time and ore (hundredths of SEK) for money.
inline constexpr std::int64_t max_agreed_minutes = 60'000'000;
inline constexpr std::int64_t max_agreed_amount_ore = 10'000'000'000;

struct BudgetOverview {
    std::int64_t remaining_minutes;
    std::int64_t remaining_amount_ore;
    double hour_percentage;
    double amount_percentage;
    std::string warning_level;
};

inline BudgetOverview calculate_budget(
    std::int64_t agreed_minutes,
    std::int64_t agreed_amount_ore,
    std::int64_t used_minutes,
    std::int64_t used_amount_ore)
{
    if (agreed_minutes <= 0 || agreed_minutes > max_agreed_minutes ||
        agreed_amount_ore <= 0 || agreed_amount_ore > max_agreed_amount_ore ||
        used_minutes < 0 || used_amount_ore < 0) {
        throw std::invalid_argument("Invalid budget values.");
    }

    std::string level = "ok";
    if (used_minutes > agreed_minutes || used_amount_ore > agreed_amount_ore) {
        level = "exceeded";
    } else if (used_minutes == agreed_minutes || used_amount_ore == agreed_amount_ore) {
        level = "exhausted";
    } else if (used_minutes * 5 >= agreed_minutes * 4 ||
               used_amount_ore * 5 >= agreed_amount_ore * 4) {
        // The 80% threshold is a documented assumption, not a specified customer requirement.
        level = "warning";
    }

    return {
        agreed_minutes - used_minutes,
        agreed_amount_ore - used_amount_ore,
        100.0 * static_cast<double>(used_minutes) / static_cast<double>(agreed_minutes),
        100.0 * static_cast<double>(used_amount_ore) / static_cast<double>(agreed_amount_ore),
        level
    };
}

} // namespace comerit
