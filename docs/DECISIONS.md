# Architecture decisions

- **Modular monolith:** one Express process and one PostgreSQL database initially; route modules are boundaries for later extraction, not separate services.
- **Identity:** a stable institutional ID is separate from a mutable username. Email is optional for future recovery.
- **Sessions:** a random opaque token is stored only as a SHA-256 hash in PostgreSQL. The browser receives the raw token only in an HTTP-only, SameSite=Lax cookie.
- **Authorization:** roles are evaluated in backend middleware. The role selected in a UI must never grant access. Future academic routes additionally require allocation/enrollment checks.
- **Passwords:** Argon2id hashes, a generated temporary password, and a `mustChangePassword` gate. Passwords are never returned or logged.
- **Auditing:** provisioning, sign-in, sign-out and credential changes create auditable records with actor and target IDs.
