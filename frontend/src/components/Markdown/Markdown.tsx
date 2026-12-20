import {
  type CSSProperties,
  type ReactNode,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Mermaid } from "mermaid";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import copy from "copy-to-clipboard";

type PrismStyle = Record<string, CSSProperties>;

const DynamicSyntaxHighlighter = lazy(() =>
  import("react-syntax-highlighter").then((module) => ({
    default: module.PrismAsync,
  })),
);

function toSpotifyEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.origin !== "https://open.spotify.com") return null;
    const normalizedPath = parsed.pathname.replace(/\/intl-\w+\//, "/");
    if (!/^\/(track|album|playlist|artist|episode|show)\/[a-zA-Z0-9]+/.test(normalizedPath)) {
      return null;
    }
    return `https://open.spotify.com/embed${normalizedPath}`;
  } catch {
    return null;
  }
}

let vscDarkPlusStyle: PrismStyle | null = null;
const loadVscDarkPlusStyle = async (): Promise<PrismStyle> => {
  if (!vscDarkPlusStyle) {
    const styleModule = await import(
      "react-syntax-highlighter/dist/esm/styles/prism"
    );
    vscDarkPlusStyle = styleModule.vscDarkPlus;
  }
  return vscDarkPlusStyle;
};

let mermaidPromise: Promise<Mermaid> | null = null;
const loadMermaid = (): Promise<Mermaid> => {
  if (!mermaidPromise) {
    mermaidPromise = Promise.all([
      import("mermaid"),
      import("@/components/mermaidConfig"),
    ])
      .then(([mermaidModule, configModule]) => {
        const instance = mermaidModule.default;
        instance.initialize(configModule.mermaidConfig);
        return instance;
      })
      .catch((error) => {
        mermaidPromise = null;
        throw error;
      });
  }
  return mermaidPromise;
};

import styles from "./Markdown.module.scss";

interface MarkdownProps {
  content: string;
}

interface CodeBlockProps {
  language: string;
  style: PrismStyle | null;
  children: ReactNode;
}

/**
 * Fenced code block with a copy affordance. Defined at module scope so the
 * copied state survives parent re-renders (an inline component with hooks gets
 * remounted on every render).
 */
function CodeBlock({ language, style, children }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const handleCopy = () => {
    copy(String(children).replace(/\n$/, ""));
    setCopied(true);

    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={styles.codeBlockContainer}>
      <div className={styles.codeBlockHeader}>
        <span className={styles.codeLanguage}>{language || "text"}</span>
        <button
          onClick={handleCopy}
          className={styles.copyButton}
          aria-label={copied ? "Copied!" : "Copy code"}
          type="button"
        >
          {copied ? "✓ copied" : "copy"}
        </button>
      </div>

      {style ? (
        <Suspense
          fallback={<div className={styles.loadingCode}>loading highlighter</div>}
        >
          <DynamicSyntaxHighlighter
            style={style}
            language={language || "text"}
            PreTag="div"
            customStyle={{
              margin: 0,
              borderRadius: "0 0 6px 6px",
              background: "#101514",
            }}
            showLineNumbers={true}
            wrapLines={true}
          >
            {String(children).replace(/\n$/, "")}
          </DynamicSyntaxHighlighter>
        </Suspense>
      ) : (
        <div className={styles.loadingCode}>loading highlighter</div>
      )}
    </div>
  );
}

export default function Markdown({ content }: MarkdownProps) {
  const [syntaxStyle, setSyntaxStyle] = useState<PrismStyle | null>(null);

  useEffect(() => {
    let active = true;
    loadVscDarkPlusStyle().then((style) => {
      if (active) setSyntaxStyle(style);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!document.querySelector(".mermaid")) return;
    let cancelled = false;
    const renderMermaid = async () => {
      try {
        const mermaid = await loadMermaid();
        if (!cancelled) {
          await mermaid.run({ querySelector: ".mermaid" });
        }
      } catch (error) {
        console.error("Mermaid rendering error:", error);
      }
    };
    void renderMermaid();
    return () => {
      cancelled = true;
    };
  }, [content]);

  return (
    <ReactMarkdown
      className={styles.markdown}
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw]}
      components={{
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || "");
          const language = match?.[1];

          if (!language) {
            if (String(children).includes("\n")) {
              return (
                <CodeBlock language="text" style={syntaxStyle}>
                  {children}
                </CodeBlock>
              );
            }
            return (
              <code className={styles.inlineCode} {...props}>
                {children}
              </code>
            );
          }

          if (language.startsWith("spotify")) {
            const spotifyUrl = String(children).trim();
            const embedUrl = toSpotifyEmbedUrl(spotifyUrl);

            if (embedUrl) {
              return (
                <div className={styles.spotifyEmbed}>
                  <iframe
                    title="Spotify Web Player"
                    src={embedUrl}
                    width="100%"
                    height={300}
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                    style={{
                      border: 0,
                      borderRadius: 8,
                      marginBottom: "-75px",
                    }}
                  />
                </div>
              );
            }

            return (
              <div className={styles.spotifyError}>
                Invalid Spotify URL. Please use a valid Spotify share link.
              </div>
            );
          }

          if (language === "mermaid") {
            return (
              <div className="mermaid">
                {String(children).replace(/\n$/, "")}
              </div>
            );
          }

          return (
            <CodeBlock language={language} style={syntaxStyle}>
              {children}
            </CodeBlock>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
