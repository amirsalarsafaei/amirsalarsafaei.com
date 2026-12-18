"use client";

import { useState } from "react";
import copy from "copy-to-clipboard";
import styles from "../page.module.scss";

interface ResumeActionsProps {
  email?: string;
}

export default function ResumeActions({ email }: ResumeActionsProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = () => {
    if (!email) return;
    copy(email);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className={styles.resumeActions}>
      <a
        href="/cv.pdf"
        download="AmirSalar-Safaei-CV.pdf"
        className={`${styles.actionButton} ${styles.actionPrimary}`}
        title="Download formatted CV PDF"
      >
        download cv.pdf
      </a>
      {email && (
        <button
          type="button"
          className={styles.actionButton}
          onClick={handleCopyEmail}
          title="Copy email address"
        >
          {copied ? "✓ email copied" : "copy email"}
        </button>
      )}
      <button
        type="button"
        className={styles.actionButton}
        onClick={handlePrint}
        title="Print this page"
      >
        print
      </button>
    </div>
  );
}
