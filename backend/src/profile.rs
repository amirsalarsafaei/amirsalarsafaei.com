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

At **Divar**, I lead the Account team and own Divar's tier-0 identity,
cellular notification, and PII services serving 100M+ user accounts while
upholding SRE reliability standards.

## When I'm not coding

- Contributing to open source projects (including upstream fixes & bug reports in gRPC/OPA)
- Exploring systems programming languages and compiler/runtime internals
- Solving competitive programming problems
- Reading about distributed systems, security architecture, and networking

I believe in writing clean, maintainable code and building systems that scale
safely under real-world traffic. My journey started with the Informatics Olympiad
and continues with deep curiosity about how systems behave down to the wire.

## Toolbox

> Go · Rust · TypeScript · Python · gRPC · Service Mesh · Kubernetes · PostgreSQL · Distributed Systems"#;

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
                        "Education",
                        "[Sharif University of Technology] Tehran, Iran\n\
                         B.Sc. in Computer Science (2020 - 2025)\n\
                         GPA: 17.9/20",
                    ),
                    section(
                        "Research Interests",
                        "• Distributed Systems & High-Availability Architecture\n\
                         • Network & Application Security (Auth, Service Mesh, Zero-Trust)\n\
                         • Databases & Operating Systems\n\
                         • Software Engineering & Type-Safe Systems",
                    ),
                    section(
                        "Work Experience",
                        "[Divar] Technical Team Lead, Account Team (Promoted from Junior → Senior SWE | April 2023 - Current)\n\
                         Iran's largest classifieds & tech platform\n\n\
                         • Lead a team of 3 engineers owning Divar's tier-0 identity, cellular (SMS) notification, and PII services (100M+ user accounts; 50M+ daily requests at <250ms p99.9), upholding SRE reliability standards\n\
                         • Identified risks in Divar's legacy custom authentication stack, took ownership of the rewrite, and delivered a zero-downtime migration to an open-source identity platform—developed and integrated an Envoy plugin for dual-auth coexistence and emergency rollback while maintaining full feature parity across both stacks and planning phased wind-down around the mobile client update window\n\
                         • Hardened web session security by moving access/refresh tokens to HttpOnly cookies and migrating all client tokens to client-based refresh, mitigating account takeover via XSS\n\
                         • Designed Server-Driven UI (SDUI) authentication pages for flexible login methods and flows; led SSR token refresh architecture with splash-screen handling and client-side implementation for the new authentication service\n\
                         • Designed and implemented an automated health-checking and failover system for SMS providers driven by real-time login success rates\n\
                         • Built and deployed a production Passkey (WebAuthn/FIDO2) authentication experiment at Divar and diagnosed the root causes behind user login conversion drops\n\
                         • Owned Divar's PII services and designed in-mesh user-identity authentication across all services in Divar's service mesh, enforcing authenticated access boundaries at the mesh layer\n\
                         • Designed a degraded authentication mode to handle database failures; investigated and benchmarked CockroachDB for infrastructure evaluation\n\
                         • Root-caused production latency spikes: diagnosed database storage bottlenecks, correlated response-time and DB latency peaks with inter-datacenter link metrics to uncover an active link benchmark missed by the datacenter team, and found missing TCP_NODELAY on Android (Square Wire) interacting with grpc-go END_STREAM flushing (github.com/grpc/grpc-go/issues/9618)\n\
                         • System owner on Open-Platform: contributed to API design and implementation across Open-Platform and related services, and owned its developer experience and documentation (Kenar Docs)\n\
                         • Improved API gateway latency using Open Policy Agent (OPA)\n  \
                           - Reduced latency from 200ms to <5ms at the 99.9th percentile\n  \
                           - Applied policy code generation and contributed to the OPA Envoy plugin\n\
                         • Designed & implemented a distributed gRPC rate-limiting system\n\
                         • Developed a custom RFC-compliant OAuth server\n\n\
                         [CafeBazaar] Software Engineer (July 2022 – April 2023)\n\n\
                         • Built a multi-tenant e-commerce platform with Django-Tenants\n\
                         • Integrated Auto-TLS certificate provisioning via Caddy\n\
                         • Optimized PostgreSQL schema creation and tenant provisioning",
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
                        "Teaching & Volunteering",
                        "[Teaching Assistant] Fall 2021 - Current\n\
                         • Basic Programming (Fall 2021)\n\
                         • Principal of Computer Systems (Fall 2022)\n\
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
                        "Projects",
                        "[Lock-Free Concurrency Research — UBC (Remote)]\n\
                         • Researched and implemented lock-free synchronization primitives and concurrent data structures & algorithms in C++\n\n\
                         [3D Terminal Portfolio & SSH TUI]\n\
                         • Interactive 3D workspace with Three.js & custom POSIX-ish browser shell\n\
                         • Live Bubble Tea TUI served over SSH & WebSocket (ssh.amirsalarsafaei.com)\n\
                         • Full-stack Rust/Tonic gRPC backend + Next.js frontend\n\n\
                         [SQLC PGX Monitoring (90+ GitHub Stars)]\n\
                         • Go pgx & sqlc observability library with OpenTelemetry metrics/traces, connection-pool monitoring, and slog integration\n\n\
                         [Raspberry AI Assistant]\n\
                         • Implemented Silero VAD & facial recognition\n\
                         • Integrated Neo4j knowledge graph\n\
                         • Used Gemini & Whisper for conversation",
                    ),
                    section(
                        "Competitions",
                        "• LLM Hackathon 2024 - First Place\n  \
                           - Quantized Falcon model for low-end systems\n  \
                           - Achieved 7GB memory usage without GPU\n\n\
                         • AI Cup 2023 - Second Place\n  \
                           - Multi-agent RISK-like game\n  \
                           - Graph & heuristic algorithms\n\n\
                         • Torob Data Challenge 2023 - First Place\n  \
                           - Learning to Rank implementation\n  \
                           - NDCG score: 0.83\n  \
                           - Used: XGBoost, BM25, text processing\n\n\
                         • Optimizer2022 - First Place\n  \
                           - Multi-Manifold Clustering\n  \
                           - Custom DBSCAN extension",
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
                        "Hobbies",
                        "• Linux Enthusiast\n  \
                           - NixOS on M2 MacBook via Asahi\n  \
                           - Custom DE: Hyprland & Waybar\n\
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
