const cv = `Name: AmirSalar Safaei Ghaderi
Contact Information:

Email: amirs.s.g.o@gmail.com
GitHub: github.com/amirsalarsafaei
Website: amirsalarsafaei.com

Education
---------
Sharif University of Technology, Tehran, Iran
  B.Sc. in Computer Science (2020 - 2025)
  GPA: 17.9/20

Research Interests
------------------
• Software Engineering & Distributed Systems
• Network and Application Security
• Databases & Operating Systems

Work Experience
---------------
[Divar] Technical Team Lead, Account Team (Junior -> Senior -> Lead | April 2023 - Present)
Iran's largest classifieds & tech platform

• Lead a team of 3 engineers owning Divar's tier-0 identity, cellular (SMS)
  notification, and PII services (100M+ user accounts; 50M+ daily requests at
  <250ms p99.9), upholding SRE reliability standards.
• Identified risks in Divar's legacy custom authentication stack, took
  ownership of the rewrite, and delivered a zero-downtime migration to an
  open-source identity platform—developed and integrated an Envoy plugin for
  dual-auth coexistence and emergency rollback while keeping feature parity
  across phased mobile client wind-down.
• Hardened web session security by moving access/refresh tokens to HttpOnly
  cookies and migrating all client tokens to client-based refresh, mitigating
  account takeover via XSS.
• Designed Server-Driven UI (SDUI) authentication pages for flexible login
  methods and flows; led SSR token refresh with splash-screen handling and
  client-side implementation for the new authentication service.
• Built an automated health-checking and failover system for SMS providers
  driven by real-time login success rates.
• Built and deployed a production Passkey (WebAuthn/FIDO2) authentication
  experiment at Divar and diagnosed the root causes behind login conversion drops.
• Owned Divar's PII services and designed in-mesh user-identity authentication
  across all services in Divar's service mesh, enforcing authenticated access
  boundaries at the mesh layer.
• Designed a degraded authentication mode for database failures; investigated
  and benchmarked CockroachDB for infrastructure evaluation.
• Root-caused production latency spikes: diagnosed database storage bottlenecks,
  correlated response-time and DB latency peaks with inter-datacenter link
  metrics to uncover an active link benchmark missed by the datacenter team,
  and found missing TCP_NODELAY on Android (Square Wire) interacting with
  grpc-go END_STREAM flushing (github.com/grpc/grpc-go/issues/9618).
• System owner on Open-Platform: contributed to API design and implementation
  across Open-Platform and related services, and owned its developer experience
  and documentation (Kenar Docs).
• Improved API gateway latency using Open Policy Agent (OPA): reduced p99.9
  latency from 200ms to <5ms via policy code generation and contributed to the
  OPA Envoy plugin.
• Designed & implemented a distributed gRPC rate-limiting system and an
  RFC-compliant OAuth server.

[CafeBazaar] Software Engineer (July 2022 – April 2023)

• Built a multi-tenant e-commerce platform using Django-Tenants.
• Integrated Auto-TLS certificates via Caddy and optimized PostgreSQL schema
  creation.

Awards & Honors
---------------
• Divar Bug Bounty Champion (https://divar.ir/page/bug-bounty): Achieved
  Champion rank despite employee reports counting at 20–30% weight; found
  multiple RCEs, network policy holes, and IDORs.
• National University Entrance Exam: Rank 466 / 155,000 (2020)
• Iran National Olympiad in Informatics: Silver Medal (2019)

Teaching & Volunteering
-----------------------
• Teaching Assistant at Sharif University (Fall 2021 - 2024): Basic & Advanced
  Programming, Principles of Computer Systems, Probability Theory, Operating Systems
• IOI Exam Grader (2021) & IOI Tutor (Aug 2020 – Jul 2022)

Projects & Research
-------------------
• Lock-Free Concurrency Research (UBC, Remote): Researched and implemented
  lock-free synchronization primitives and concurrent data structures &
  algorithms in C++.
• SQLC PGX Monitoring (90+ stars): Go pgx/sqlc observability library with
  OpenTelemetry metrics/traces, connection-pool monitoring, and slog integration
• Raspberry AI Assistant: Silero VAD, facial recognition, Neo4j, Gemini & Whisper
• 3D Terminal Portfolio & SSH TUI: Three.js interactive laptop + Bubble Tea SSH server

Competitions
------------
• LLM Hackathon 2024 — 1st Place (Falcon quantization, 7GB RAM without GPU)
• AI Cup 2023 — 2nd Place (multi-agent game AI)
• Torob Data Challenge 2023 — 1st Place (Learning to Rank, NDCG 0.83)
• Optimizer 2022 — 1st Place (Multi-Manifold Clustering / DBSCAN extension)

Technical Skills
----------------
Languages:  Go, Rust, Python, TypeScript, JavaScript, Java, C++, SQL
Systems:    gRPC, Protobuf, Service Mesh, OAuth 2.0 / OIDC, WebAuthn / Passkeys,
            OPA / Envoy, OpenTelemetry, Kubernetes, Docker, PostgreSQL, Redis,
            RabbitMQ, Linux / NixOS
`;

export default cv;
