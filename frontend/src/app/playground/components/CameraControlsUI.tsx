"use client";

import React, { useState } from "react";
import {
  FaCube,
  FaDesktop,
  FaMusic,
  FaLinux,
  FaKeyboard,
  FaTerminal,
  FaRegCopy,
  FaCheck,
  FaPowerOff,
} from "react-icons/fa";
import copy from "copy-to-clipboard";
import { GopherIcon } from "./GopherIcon";

interface CameraControlsUIProps {
  activeView: string;
  laptopPowered: boolean;
  onViewChange: (view: string) => void;
  onPowerToggle: () => void;
}

const SSH_COMMAND = "ssh ssh.amirsalarsafaei.com";

const VIEWS: { id: string; label: string; icon: React.ReactNode }[] = [
  {
    id: "default",
    label: "Room",
    icon: <FaCube className="room-icon" />,
  },
  {
    id: "screen",
    label: "Screen",
    icon: <FaDesktop className="screen-icon" />,
  },
  {
    id: "keyboard",
    label: "Keys",
    icon: <FaKeyboard className="keyboard-icon" />,
  },
  {
    id: "gopher",
    label: "Gopher",
    icon: <GopherIcon className="gopher-icon" />,
  },
  { id: "music", label: "Music", icon: <FaMusic className="music-icon" /> },
  { id: "tux", label: "Tux", icon: <FaLinux className="tux-icon" /> },
];

const CameraControlsUI: React.FC<CameraControlsUIProps> = ({
  activeView,
  laptopPowered,
  onViewChange,
  onPowerToggle,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    copy(SSH_COMMAND);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="controls-container">
      <div className="controls-bar">
        <button
          type="button"
          className={`controls-ssh${copied ? " is-copied" : ""}`}
          onClick={handleCopy}
          title="Copy SSH command"
        >
          <FaTerminal aria-hidden />
          <code>{copied ? "copied!" : SSH_COMMAND}</code>
          {copied ? <FaCheck aria-hidden /> : <FaRegCopy aria-hidden />}
        </button>

        <div className="controls-views" role="group" aria-label="Camera views">
          {VIEWS.map((v) => {
            const isActive = activeView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                className={isActive ? "is-active" : undefined}
                aria-pressed={isActive}
                onClick={() => onViewChange(v.id)}
                title={`Focus ${v.label}`}
              >
                {v.icon}
                <span className="cam-label">{v.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`controls-power${laptopPowered ? " is-on" : ""}`}
          onClick={onPowerToggle}
          title={laptopPowered ? "Power off laptop" : "Power on laptop"}
          aria-label={laptopPowered ? "Power off laptop" : "Power on laptop"}
          aria-pressed={laptopPowered}
        >
          <FaPowerOff aria-hidden />
        </button>
      </div>
    </div>
  );
};

export default CameraControlsUI;
