use salar_interface::profile::{
    profile_server::Profile, skill::Level, GetProfileRequest, GetProfileResponse, Link, Resume,
    ResumeSection, Skill,
};

/// Single source of truth for the "about me" content shared by every client
/// (website + SSH terminal). Bio / current focus / resume bodies are Markdown
/// (or preformatted text) so consumers can render them however they like.
const PROFILE_NAME: &str = "AmirSalar Safaei";
const PROFILE_TITLE: &str = "Technical Team Lead · Distributed Systems & Security";

const PROFILE_BIO: &str = r#"Hello! I'm a software engineer and technical team lead who loves building
resilient distributed systems, identity & security infrastructure, and
type-safe, maintainable software.

At **Divar**, I lead the Account team and own its tier-0 identity,
cellular notification, and PII services serving 100M+ user accounts while
upholding SRE reliability standards.

## Outside of work

- Contributing to open-source projects (including upstream fixes & bug reports in gRPC/OPA)
- Exploring systems programming languages and compiler/runtime internals
- Solving competitive programming problems
- Reading about distributed systems, security architecture, and networking

My journey started with the Informatics Olympiad and evolved into a deep
curiosity about how systems behave down to the wire—from storage engines
and TCP packets to service mesh boundaries.

## Toolbox

> Go · Rust · TypeScript · Python · gRPC · Service Mesh · Envoy / OPA · Kubernetes · PostgreSQL · NixOS"#;

const CURRENT_FOCUS: &str = r#"# Current Focus

## At Work (Divar)
- Leading the Account team — Authentication, Cellular Notifications, and PII services
- Hardening service mesh security boundaries for sensitive PII consumers
- Reliability engineering for high-throughput identity and messaging pipelines

## Personal Projects
- Contributing to open-source networking, gRPC, and security tooling
- Building developer tools, interactive terminals, and reproducible NixOS setups

## Learning
- Advanced distributed systems and consensus protocols
- Service mesh internals, zero-trust architecture, and low-level networking"#;

const RESUME_FULL_NAME: &str = "AmirSalar Safaei Ghaderi";
const RESUME_EMAIL: &str = "amirs.s.g.o@gmail.com";
const RESUME_GITHUB_URL: &str = "https://github.com/amirsalarsafaei";

/// Profile photo URL shared by every client. Defaults to the local public
/// asset; override with $PROFILE_IMAGE_URL in production to point at the
/// public upload host (e.g. http://amirsalarsafaei.com/images/<uuid>.jpg).
const PROFILE_IMAGE_URL: &str = "/amirsalar-photo.jpg";

fn profile_image_url() -> String {
    std::env::var("PROFILE_IMAGE_URL")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| PROFILE_IMAGE_URL.to_string())
}

#[derive(Default)]
pub struct ProfileServicer {}

impl ProfileServicer {
    pub fn new() -> Self {
        Self {}
    }
}

fn skill(name: &str, level: Level) -> Skill {
    Skill {
        name: name.to_string(),
        level: level as i32,
    }
}

fn section(heading: &str, body: &str) -> ResumeSection {
    ResumeSection {
        heading: heading.to_string(),
        body: body.to_string(),
    }
}

fn link(label: &str, url: &str) -> Link {
    Link {
        label: label.to_string(),
        url: url.to_string(),
    }
}

#[tonic::async_trait]
impl Profile for ProfileServicer {
    async fn get_profile(
        &self,
        _request: tonic::Request<GetProfileRequest>,
    ) -> Result<tonic::Response<GetProfileResponse>, tonic::Status> {
        Ok(tonic::Response::new(GetProfileResponse {
            name: PROFILE_NAME.to_string(),
            title: PROFILE_TITLE.to_string(),
            bio: PROFILE_BIO.to_string(),
            current_focus: CURRENT_FOCUS.to_string(),
            skills: vec![
                skill("golang", Level::Expert),
                skill("python", Level::Expert),
                skill("typescript", Level::Expert),
                skill("rust", Level::Proficient),
                skill("java", Level::Proficient),
                skill("cpp", Level::Learning),
                skill("distributed-systems", Level::Passion),
                skill("security-architecture", Level::Passion),
                skill("concurrent-programming", Level::Passion),
                skill("type-safety", Level::Passion),
                skill("open-source", Level::Passion),
            ],
            resume: Some(Resume {
                full_name: RESUME_FULL_NAME.to_string(),
                email: RESUME_EMAIL.to_string(),
                github_url: RESUME_GITHUB_URL.to_string(),
                sections: vec![
                    section(
                        "Work Experience",
                        "[Divar] Technical Team Lead, Account Team (Aug 2026 – Present) · Junior → Senior SWE (April 2023 – Present)\n\
                         Iran's largest classifieds & tech platform\n\n\
                         • Leadership & Scale: Lead a team of 3 engineers owning Divar's tier-0 identity, cellular (SMS) notification, and PII services (100M+ user accounts; 50M+ daily requests at <250ms p99.9), upholding SRE reliability standards across critical login paths.\n\
                         • Zero-Downtime Auth Migration: Identified risks in Divar's legacy auth stack, owned the rewrite, and delivered a zero-downtime migration to an open-source identity platform—built an Envoy plugin for dual-auth coexistence and emergency rollback while preserving parity through phased mobile wind-down.\n\
                         • Mesh & Session Security: Architected in-mesh user-identity authentication across all services in Divar's service mesh (including PII consumers), enforcing mesh-layer access boundaries; moved web access/refresh tokens to HttpOnly cookies with client-based refresh to prevent account takeover via XSS.\n\
                         • Login UX & Passkeys: Designed Server-Driven UI (SDUI) auth flows for pluggable login methods, architected SSR token refresh with splash-screen handling, and led client-side rollout; deployed a production Passkey (WebAuthn/FIDO2) experiment and root-caused login conversion drops.\n\
                         • Availability & Failover: Built automated SMS provider health-checking and failover driven by real-time login success rates; designed degraded auth mode to sustain availability during DB outages and benchmarked CockroachDB.\n\
                         • Latency Debugging: Root-caused production latency spikes across storage, network, and RPC layers—diagnosed DB storage bottlenecks, correlated response/DB spikes with inter-datacenter link metrics to uncover an active link benchmark missed by the datacenter team, and found missing TCP_NODELAY on Android (Square Wire) hitting grpc-go END_STREAM flushing (github.com/grpc/grpc-go/issues/9618).\n\
                         • Open-Platform & API Gateway: System owner on Open-Platform (API design, DX, Kenar Docs); cut API gateway p99.9 latency from 200ms to <5ms via OPA policy code generation—contributed to the OPA Envoy plugin (v0.69.0) and reported an OPA compiler inlining bug (github.com/open-policy-agent/opa/issues/6909).\n\
                         • Core Platform Services: Built protobuf-annotated distributed gRPC rate limiting and an RFC-compliant OAuth 2.0 server.\n\n\
                         [CafeBazaar] Software Engineer (July 2022 – April 2023)\n\n\
                         • Built a multi-tenant e-commerce platform with Django-Tenants\n\
                         • Integrated Auto-TLS certificate provisioning via Caddy\n\
                         • Optimized PostgreSQL schema creation and tenant provisioning",
                    ),
                    section(
                        "Education",
                        "[Sharif University of Technology] Tehran, Iran\n\
                         B.Sc. in Computer Science (2020 – 2025)\n\
                         GPA: 17.9/20",
                    ),
                    section(
                        "Projects",
                        "[Lock-Free Concurrency Research — UBC (Remote)]\n\
                         • Researched and implemented lock-free synchronization primitives and concurrent data structures & algorithms in C++\n\n\
                         [3D Terminal Portfolio & SSH TUI]\n\
                         • Interactive 3D workspace with Three.js & custom POSIX-ish browser shell\n\
                         • Live Bubble Tea TUI served over SSH & WebSocket (ssh.amirsalarsafaei.com)\n\
                         • Full-stack Rust/Tonic gRPC backend + Next.js frontend\n\n\
                         [SQLC PGX Monitoring (90+ GitHub Stars)]\n\
                         • Go pgx & sqlc observability library with OpenTelemetry metrics/traces, connection-pool monitoring, and slog integration (github.com/amirsalarsafaei/sqlc-pgx-monitoring)\n\n\
                         [Raspberry AI Assistant]\n\
                         • Implemented Silero VAD & facial recognition\n\
                         • Integrated Neo4j knowledge graph\n\
                         • Used Gemini & Whisper for conversation",
                    ),
                    section(
                        "Awards",
                        "• Divar Bug Bounty Champion (divar.ir/page/bug-bounty)\n  \
                           - Achieved Champion rank despite employee submissions counting at 20–30% weight\n  \
                           - Discovered multiple RCEs, network policy holes, and IDORs\n\
                         • National University Entrance Exam: Rank 466/155k (2020)\n\
                         • Iran National Olympiad in Informatics: Silver Medal (2019)\n  \
                           - Focus: combinatorics, graph theory, automata theory, algorithms",
                    ),
                    section(
                        "Competitions",
                        "• LLM Hackathon 2024 – First Place\n  \
                           - Quantized Falcon model for low-end systems\n  \
                           - Achieved 7GB memory usage without GPU\n\n\
                         • AI Cup 2023 – Second Place\n  \
                           - Multi-agent RISK-like game\n  \
                           - Graph & heuristic algorithms\n\n\
                         • Torob Data Challenge 2023 – First Place\n  \
                           - Learning to Rank implementation\n  \
                           - NDCG score: 0.83\n  \
                           - Used: XGBoost, BM25, text processing\n\n\
                         • Optimizer 2022 – First Place\n  \
                           - Multi-Manifold Clustering\n  \
                           - Custom DBSCAN extension",
                    ),
                    section(
                        "Teaching & Volunteering",
                        "[Teaching Assistant] Fall 2021 – Fall 2024\n\
                         • Basic Programming (Fall 2021)\n\
                         • Principles of Computer Systems (Fall 2022)\n\
                         • Advanced Programming (Winter 2023)\n\
                         • Probability Theory (Winter 2023)\n\
                         • Operating Systems (Fall 2024)\n\n\
                         [Other Activities]\n\
                         • IOI Exam Grader (2021)\n\
                         • IOI Tutor (Aug 2020 – Jul 2022)\n  \
                           - Taught algorithms & graph theory\n  \
                           - Topics: shortest paths, SCC, DSU, MST, LCA, 2-SAT",
                    ),
                    section(
                        "Skills",
                        "[Languages]\n\
                         • Go • Rust • Python • TypeScript • JavaScript • Java • C++ • SQL\n\n\
                         [Systems, Security & Infrastructure]\n\
                         • gRPC • Protobuf • Service Mesh • OAuth 2.0 / OIDC • WebAuthn / Passkeys\n\
                         • OPA / Envoy • OpenTelemetry • Kubernetes • Docker • PostgreSQL • Redis • RabbitMQ • Linux / NixOS",
                    ),
                    section(
                        "Research Interests",
                        "• Distributed Systems & High-Availability Architecture\n\
                         • Network & Application Security (Auth, Service Mesh, Zero-Trust)\n\
                         • Databases & Operating Systems\n\
                         • Software Engineering & Type-Safe Systems",
                    ),
                    section(
                        "Hobbies",
                        "• Linux Enthusiast\n  \
                           - NixOS on M2 MacBook via Asahi\n  \
                           - Wayland setup: Hyprland & Waybar\n\
                         • Neovim Power User\n  \
                           - Custom IDE configuration",
                    ),
                ],
            }),
            links: vec![
                link("Website", "https://amirsalarsafaei.com"),
                link("GitHub", "https://github.com/amirsalarsafaei"),
                link("Email", "mailto:amirs.s.g.o@gmail.com"),
                link("Telegram", "https://t.me/amirsalarsafaei"),
                link("LinkedIn", "https://linkedin.com/in/amir-salar-safaei"),
                link("SSH", "ssh ssh.amirsalarsafaei.com"),
            ],
            image_url: profile_image_url(),
        }))
    }
}
