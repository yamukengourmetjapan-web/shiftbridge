# ShiftBridge

ShiftBridge helps operations teams record shift handovers, assign follow-up actions, and carry outstanding work into the next shift. This repository contains two implementations maintained by Gilang Permadi.

| Directory | Application |
| --- | --- |
| [web](web) | OpsCarry, the standalone React/Vite application with Supabase authentication, handover records and reporting. The source snapshot is dated 2 September 2026. |
| [jira](jira) | The Forge application for Jira, with a project page, handovers, actions and reports. The source comes from the M2F application snapshot dated 23 August 2026. |

## Standalone application

In `web`, run `npm ci`. Set `VITE_SUPABASE_URL` and the public Supabase key expected by [the client](web/src/lib/supabase/client.js) to values from your own Supabase project. Apply the SQL migrations in filename order to that project. Use `npm run dev` for development and `npm run build` for a production build.

## Jira application

Install the Atlassian Forge CLI and use your own development site. From `jira`, install the backend packages with `npm ci`. In `jira/static/hello-world`, run `npm ci` and `npm run build`. Register your own Forge app from `jira` to assign an app ID before deploying it.

## Licensing

See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
