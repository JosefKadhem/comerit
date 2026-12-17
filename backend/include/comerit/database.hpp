#pragma once

#include <libpq-fe.h>

#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace comerit {

class DatabaseError : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};

using QueryResult = std::unique_ptr<PGresult, decltype(&PQclear)>;

class Database {
public:
    Database();
    QueryResult query(const std::string& sql, const std::vector<std::string>& values = {});
    void execute_script(const std::string& sql);

private:
    std::unique_ptr<PGconn, decltype(&PQfinish)> connection_;
};

void apply_migrations();

} // namespace comerit
