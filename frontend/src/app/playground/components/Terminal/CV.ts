const cv = `Name: AmirSalar Safaei Ghaderi
Contact Information:

Email: amirs.s.g.o@gmail.com
GitHub: github.com/amirsalarsafaei
Website: amirsalarsafaei.com

Work Experience
---------------
[Divar] Technical Team Lead, Account Team (Aug 2026 – Present) · Junior → Senior SWE (April 2023 – Present)
Iran's largest classifieds & tech platform

• Leadership & Scale: Lead a team of 3 engineers owning Divar's tier-0
  identity, cellular (SMS) notification, and PII services (100M+ user accounts;
  50M+ daily requests at <250ms p99.9), upholding SRE reliability standards
  across critical login paths.
• Zero-Downtime Auth Migration: Identified risks in Divar's legacy auth stack,
  owned the rewrite, and delivered a zero-downtime migration to an open-source
  identity platform—built an Envoy plugin for dual-auth coexistence and
  emergency rollback while preserving parity through phased mobile wind-down.
• Mesh & Session Security: Architected in-mesh user-identity authentication
  across all services in Divar's service mesh (including PII consumers),
  enforcing mesh-layer access boundaries; moved web access/refresh tokens to
  HttpOnly cookies with client-based refresh to prevent account takeover via XSS.
• Login UX & Passkeys: Designed Server-Driven UI (SDUI) auth flows for
  pluggable login methods, architected SSR token refresh with splash-screen
  handling, and led client-side rollout; deployed a production Passkey
  (WebAuthn/FIDO2) experiment and root-caused login conversion drops.
• Availability & Failover: Built automated SMS provider health-checking and
  failover driven by real-time login success rates; designed degraded auth mode
  to sustain availability during DB outages and benchmarked CockroachDB.
• Latency Debugging: Root-caused production latency spikes across storage,
  network, and RPC layers—diagnosed DB storage bottlenecks, correlated
  response/DB spikes with inter-datacenter link metrics to uncover an active
  link benchmark missed by the datacenter team, and found missing TCP_NODELAY
  on Android (Square Wire) hitting grpc-go END_STREAM flushing
  (github.com/grpc/grpc-go/issues/9618).
• Open-Platform & API Gateway: System owner on Open-Platform (API design, DX,
  Kenar Docs); cut API gateway p99.9 latency from 200ms to <5ms via OPA policy
  code generation—contributed to the OPA Envoy plugin (v0.69.0) and reported an
  OPA compiler inlining bug (github.com/open-policy-agent/opa/issues/6909).
• Core Platform Services: Built protobuf-annotated distributed gRPC rate
  limiting and an RFC-compliant OAuth 2.0 server.

[CafeBazaar] Software Engineer (July 2022 – April 2023)

• Built a multi-tenant e-commerce platform with Django-Tenants
• Integrated Auto-TLS certificate provisioning via Caddy
• Optimized PostgreSQL schema creation and tenant provisioning

Education
---------
Sharif University of Technology, Tehran, Iran
  B.Sc. in Computer Science (2020 – 2025)
  GPA: 17.9/20

Projects
--------
• Lock-Free Concurrency Research — UBC (Remote): Researched and implemented
  lock-free synchronization primitives and concurrent data structures &
  algorithms in C++.
• 3D Terminal Portfolio & SSH TUI: Three.js interactive workspace + live Bubble
  Tea TUI over SSH & WebSocket (ssh.amirsalarsafaei.com) on Rust/Tonic gRPC +
  Next.js.
• SQLC PGX Monitoring (90+ GitHub Stars): Go pgx & sqlc observability library
  with OpenTelemetry metrics/traces, connection-pool monitoring, and slog
  integration (github.com/amirsalarsafaei/sqlc-pgx-monitoring).
• Raspberry AI Assistant: Silero VAD, facial recognition, Neo4j knowledge
  graph, Gemini & Whisper.

Awards
------
• Divar Bug Bounty Champion (divar.ir/page/bug-bounty): Achieved Champion rank
  despite employee submissions counting at 20–30% weight; discovered multiple
  RCEs, network policy holes, and IDORs.
• National University Entrance Exam: Rank 466/155k (2020)
• Iran National Olympiad in Informatics: Silver Medal (2019)
  - Focus: combinatorics, graph theory, automata theory, algorithms

Competitions
------------
• LLM Hackathon 2024 – First Place (quantized Falcon model, 7GB RAM without GPU)
• AI Cup 2023 – Second Place (multi-agent RISK-like game, graph & heuristics)
• Torob Data Challenge 2023 – First Place (Learning to Rank, NDCG 0.83, XGBoost/BM25)
• Optimizer 2022 – First Place (Multi-Manifold Clustering, custom DBSCAN extension)

Teaching & Volunteering
-----------------------
[Teaching Assistant] Fall 2021 – Fall 2024
• Basic Programming (Fall 2021)
• Principles of Computer Systems (Fall 2022)
• Advanced Programming (Winter 2023)
• Probability Theory (Winter 2023)
• Operating Systems (Fall 2024)

[Other Activities]
• IOI Exam Grader (2021)
• IOI Tutor (Aug 2020 – Jul 2022) — algorithms & graph theory

Skills
------
Languages:  Go, Rust, Python, TypeScript, JavaScript, Java, C++, SQL
Systems:    gRPC, Protobuf, Service Mesh, OAuth 2.0 / OIDC, WebAuthn / Passkeys,
            OPA / Envoy, OpenTelemetry, Kubernetes, Docker, PostgreSQL, Redis,
            RabbitMQ, Linux / NixOS

Research Interests
------------------
• Distributed Systems & High-Availability Architecture
• Network & Application Security (Auth, Service Mesh, Zero-Trust)
• Databases & Operating Systems
• Software Engineering & Type-Safe Systems

Hobbies
-------
• Linux Enthusiast
  - NixOS on M2 MacBook via Asahi
  - Wayland setup: Hyprland & Waybar
• Neovim Power User
  - Custom IDE configuration
`;

export default cv;
