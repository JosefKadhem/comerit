#include "comerit/budget.hpp"

#include <functional>
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

void require(bool condition, const char* message)
{
    if (!condition) throw std::runtime_error(message);
}

void rejects(const std::function<void()>& operation)
{
    try { operation(); }
    catch (const std::invalid_argument&) { return; }
    throw std::runtime_error("Invalid input was accepted.");
}

int main()
{
    using comerit::calculate_budget;
    const std::vector<std::pair<std::string, std::function<void()>>> tests = {
        {"zero usage leaves the full budget available", [] {
            auto result = calculate_budget(6000, 1'000'000, 0, 0);
            require(result.remaining_minutes == 6000 && result.remaining_amount_ore == 1'000'000, "Incorrect remaining budget.");
            require(result.hour_percentage == 0 && result.warning_level == "ok", "Zero usage triggered a warning.");
        }},
        {"usage just below 80 percent does not trigger a warning", [] {
            require(calculate_budget(100, 100, 79, 79).warning_level == "ok", "Warning triggered too early.");
        }},
        {"exactly 80 percent of the time budget triggers a warning", [] {
            require(calculate_budget(100, 100, 80, 20).warning_level == "warning", "The time threshold was missed.");
        }},
        {"money usage can trigger a warning before time usage", [] {
            require(calculate_budget(100, 100, 20, 80).warning_level == "warning", "The money threshold was missed.");
        }},
        {"an exactly exhausted budget is distinct from an overrun", [] {
            auto result = calculate_budget(100, 100, 100, 50);
            require(result.warning_level == "exhausted" && result.remaining_minutes == 0, "Incorrect status at the exact limit.");
        }},
        {"overruns retain negative remaining values", [] {
            auto result = calculate_budget(100, 100, 101, 120);
            require(result.warning_level == "exceeded", "The overrun was hidden.");
            require(result.remaining_minutes == -1 && result.remaining_amount_ore == -20, "The overrun was clamped away.");
        }},
        {"small budgets do not round the warning threshold down", [] {
            require(calculate_budget(3, 100, 2, 0).warning_level == "ok", "2/3 is below 80 percent.");
            require(calculate_budget(6, 100, 5, 0).warning_level == "warning", "5/6 is above 80 percent.");
        }},
        {"zero budgets and negative values are rejected", [] {
            rejects([] { calculate_budget(0, 100, 0, 0); });
            rejects([] { calculate_budget(100, 0, 0, 0); });
            rejects([] { calculate_budget(100, 100, -1, 0); });
            rejects([] { calculate_budget(100, 100, 0, -1); });
        }},
        {"the largest allowed budget works without integer overflow", [] {
            auto result = calculate_budget(comerit::max_agreed_minutes, comerit::max_agreed_amount_ore,
                comerit::max_agreed_minutes * 4 / 5, comerit::max_agreed_amount_ore * 4 / 5);
            require(result.warning_level == "warning", "Incorrect result for a large budget.");
            rejects([] { calculate_budget(comerit::max_agreed_minutes + 1, 100, 0, 0); });
        }}
    };

    int failed = 0;
    for (const auto& [name, run] : tests) {
        try {
            run();
            std::cout << "PASS: " << name << '\n';
        } catch (const std::exception& error) {
            ++failed;
            std::cerr << "FAIL: " << name << ": " << error.what() << '\n';
        }
    }
    std::cout << tests.size() - static_cast<std::size_t>(failed) << '/' << tests.size() << " test cases passed.\n";
    return failed == 0 ? 0 : 1;
}
