# .NET services

This directory is reserved for .NET services, their libraries and solution
files. No .NET service has been introduced yet. The [Node API](../apps/api)
continues to serve all current endpoints.

When a service is ready, document its `dotnet build` and `dotnet test`
commands here. Keep the .NET build independent of pnpm and Turbo. Place
test projects under the relevant [test category](../tests/README.md).
Check the client contract against both implementations before moving traffic.

The [project structure draft](../docs/workbench/adrs/0001-project-structure.md)
leaves the service names and solution layout open.
