# Source-code

- React application in [`apps/web`](../../apps/web/)
- Vite.js + React.js + Material UI
- Always find a way using a type safe code that can catch error at compile time
- Use atomic components only when it is needed, if two parts of the applications need something
- Always prefer having one symbol per file (function, constant, interface, ...)

# Execute

- Use `docker compose exec node <COMMAND>` to execute command
- Use `npm -w apps/web` to execute commands for this particular project
- Use [llms.txt](https://docs.docker.com/llms-full.txt) to find out more about docker

# Material UI

- Check `package.json` if `@mui/material` is listed in the `dependencies`.
- Use Use [llms.txt](https://mui.com/material-ui/llms.txt) for informations about the best practices when creating / updating code

# React

- See [react.dev](https://react.dev) for best practices when using react

# Troubleshouting

- Take screenshot to check your solution
- Remove the screenshot after resolution
