#pragma once

#include "comerit/database.hpp"

#include <nlohmann/json_fwd.hpp>
#include <string>

namespace comerit {

nlohmann::json invoice_summary(Database& db, const std::string& month);

} // namespace comerit
