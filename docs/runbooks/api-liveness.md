# Check API liveness

Use this check when the web page loads but API requests fail. It applies
to the [local Compose stack](../local-backend.md#docker-compose) with its
default port. The [static demo](../deployment.md#static-demo) runs without
an API. If you are using that build, stop here.

## Check

From the machine running the local stack, send one anonymous request.
If you changed `T3_WEB_PORT`, substitute your local port.

```sh
curl --silent --show-error --include --max-time 5 http://127.0.0.1:8080/api/live
```

## Interpret the result

| Response | Next step |
| --- | --- |
| HTTP 200 with JSON `{"status":"ok"}` | Stop the liveness check. The API answered. Test the failing feature separately. |
| HTTP 200 with HTML, or HTTP 404 | Check that the local web server forwards `/api/` to the API. A page response can come from the static fallback. |
| Connection refused or timeout | Check the local port and run `docker compose --env-file docker/.env ps` from the repository root. |
| Other response | Record the status code and verify the [API contract](../deployment.md#optional-backend). |

The [liveness handler](../../apps/api/src/server.ts) does not test the
database, worker or external providers. This procedure changes no state
and requires no rollback. If the check still fails, continue in the
operator's private runbook. Follow the [publication boundary](../public-private-boundary.md#runbooks)
when sharing results.
