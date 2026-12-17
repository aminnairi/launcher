# General

- Project is located at `../../apps/server`
- Prefer functional programming style
- Never throw anything and use error as values
- Prefer using type safe solution for errors to be thrown at compile time
- The backend also serves the frontend and act as a static file server

# Execute

- Project is a monorepository
- Use `docker compose exec node <COMMAND>` to issue commands
- Use `npm -w apps/server <COMMAND>` in order to issue npm commands for this project

# tRPC

- Backend use tRPC for connecting with the frontend
- See [llms.txt](https://trpc.io/llms.txt) for informations about how to use this library

# Rolldown

- Backend use Rolldown for transpiling the source-code into JavaScript
- See [llms.txt](https://rolldown.rs/llms.txt) for informations about how to use this library
