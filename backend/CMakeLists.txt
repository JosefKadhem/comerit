cmake_minimum_required(VERSION 3.20)
project(comerit LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include(CTest)
option(COMERIT_BUILD_SERVER "Build the API server and its database dependencies" ON)

add_library(comerit_domain INTERFACE)
target_include_directories(comerit_domain INTERFACE include)

if(BUILD_TESTING)
    add_executable(budget_tests tests/budget_tests.cpp)
    target_link_libraries(budget_tests PRIVATE comerit_domain)
    add_test(NAME budget_calculations COMMAND budget_tests)
endif()

if(COMERIT_BUILD_SERVER)
    find_package(PostgreSQL REQUIRED)
    find_package(nlohmann_json CONFIG REQUIRED)
    find_package(PkgConfig REQUIRED)
    pkg_check_modules(HTTPLIB REQUIRED IMPORTED_TARGET cpp-httplib)
    add_executable(comerit_api src/main.cpp src/database.cpp src/invoice_summary.cpp)
    target_link_libraries(comerit_api PRIVATE comerit_domain PostgreSQL::PostgreSQL
        nlohmann_json::nlohmann_json PkgConfig::HTTPLIB)
    if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
        target_compile_options(comerit_api PRIVATE -Wall -Wextra -Wpedantic)
    endif()
endif()
