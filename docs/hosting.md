# Hosting

https://wrapped.olostep.com runs on one EC2 server in us-east-1 (AWS profile `olostep`). Every push to `main` deploys through GitHub Actions.

## Resources

| What             | ID or name                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server           | `i-0b7dcc4cbb194244e` (`olostep-wrapped`): c9g.2xlarge (8 vCPU Graviton5, 16 GB), Ubuntu 24.04 arm64, 100 GB gp3                                        |
| Public IP        | `44.204.16.131`: auto-assigned, no Elastic IP (our SSO role can't allocate one). It changes only if the server is stopped and started; then update DNS. |
| DNS              | `wrapped.olostep.com` A record to the IP, in Google Cloud DNS (olostep.com is not on Route 53)                                                          |
| Firewall         | `sg-0e03a10f7f504abca` (`olostep-wrapped-sg`): ports 80, 443 and 5432 (Postgres), no SSH                                                                |
| Server role      | `olostep-wrapped-ssm`: Session Manager, and reading `/olostep-wrapped/*` from Parameter Store                                                           |
| GitHub role      | `olostep-wrapped-github-deploy`: assumable only by this repo's `main` (OIDC), may only run Run Command on this server                                   |
| GitHub variables | `AWS_DEPLOY_ROLE_ARN`, `DEPLOY_INSTANCE_ID` (IDs, not secrets)                                                                                          |
| Deploy key       | `olostep-wrapped-server`, read-only; its private half never leaves the server                                                                           |

## How it runs

Caddy (automatic HTTPS) spreads requests over 8 `next start` processes, one per core (`olostep-wrapped@3001` to `@3008`), running as user `wrapped`. Each commit is built in `/opt/olostep-wrapped/releases/<sha>`; `current` points at the live one, and the last 5 are kept. Server setup is `deploy/bootstrap.sh` (the instance's user data; re-run it as root to apply changes).

## Database

Postgres 16 on the same server, port 5432 open to the internet (devs have no AWS access), TLS only (Caddy's Let's Encrypt certificate, copied daily by `olostep-wrapped-pg-cert`), password auth.

- **Production:** database `wrapped`, user `wrapped_app`, localhost only. Its `DATABASE_URL` is in Parameter Store `/olostep-wrapped/prod/DATABASE_URL`.
- **Devs:** user `dev` (shared password, can create databases, can't connect to `wrapped`), one database `dev_<name>` per person. The login is in Parameter Store `/olostep-wrapped/dev/DATABASE_URL`; share it with the team privately, never in git.
- **Admin:** on the server, `sudo -u postgres psql`.
- No backups: the server's disk is the only copy.

## Deploy and roll back

- **Deploy:** push to `main`. After the `check` job, the `deploy` job runs `olostep-wrapped-deploy <sha>` on the server: load secrets, build, restart, check that every process answers, and roll back to the previous release if one doesn't.
- **Roll back:** in Actions, open an older green run on `main` and re-run it. A kept release switches back in seconds.

## Secrets

Secrets live only in Parameter Store as `/olostep-wrapped/prod/NAME` (SecureString). Each deploy writes them to `/etc/olostep-wrapped.env`. Add one from your own terminal, never in an agent chat or a commit:

```bash
read -rs v && aws --profile olostep ssm put-parameter --type SecureString --name /olostep-wrapped/prod/NAME --value "$v"
```

Then add `NAME` to `lib/env.ts` and `.env.example` and push. To pick up a changed value without a code change, re-run the latest deploy.

## Shell on the server

```bash
aws --profile olostep ssm start-session --target i-0b7dcc4cbb194244e
```

Needs the Session Manager plugin. Logs: `journalctl -u 'olostep-wrapped@*'` and `journalctl -u caddy`.
