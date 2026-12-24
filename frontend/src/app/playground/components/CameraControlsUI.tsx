"use client";

import React, { memo, useState } from "react";
import {
  FaCube,
  FaDesktop,
  FaLinux,
  FaKeyboard,
  FaTerminal,
  FaRegCopy,
  FaCheck,
  FaPowerOff,
  FaServer,
  FaVolumeUp,
  FaVolumeMute,
  FaProjectDiagram,
  FaGamepad,
} from "react-icons/fa";
import copy from "copy-to-clipboard";
import { GopherIcon } from "./GopherIcon";
import {
  STUDIO_THEMES,
  type PlaygroundViewId,
  type StudioThemeId,
} from "./laptopInput";

interface CameraControlsUIProps {
  activeView: string;
  laptopPowered: boolean;
  soundOn: boolean;
  theme: StudioThemeId;
  onViewChange: (view: PlaygroundViewId) => void;
  onPowerToggle: () => void;
  onSoundToggle: () => void;
  onCycleTheme: () => void;
}

const SSH_COMMAND = "ssh ssh.amirsalarsafaei.com";

const VIEWS: {
  id: PlaygroundViewId;
  keyHint: string;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "default",
    keyHint: "1",
    label: "Room",
    icon: <FaCube className="room-icon" />,
  },
  {
    id: "screen",
    keyHint: "2",
    label: "Screen",
    icon: <FaDesktop className="screen-icon" />,
  },
  {
    id: "keyboard",
    keyHint: "3",
    label: "Keys",
    icon: <FaKeyboard className="keyboard-icon" />,
  },
  {
    id: "gopher",
    keyHint: "4",
    label: "Gopher",
    icon: <GopherIcon className="gopher-icon" />,
  },
  {
    id: "mesh",
    keyHint: "5",
    label: "Mesh",
    icon: <FaProjectDiagram className="mesh-icon" />,
  },
  {
    id: "tux",
    keyHint: "6",
    label: "Tux",
    icon: <FaLinux className="tux-icon" />,
  },
  {
    id: "homelab",
    keyHint: "7",
    label: "Lab",
    icon: <FaServer className="lab-icon" />,
  },
  {
    id: "arcade",
    keyHint: "8",
    label: "Arcade",
    icon: <FaGamepad className="arcade-icon" />,
  },
];

const CameraControlsUI: React.FC<CameraControlsUIProps> = ({
  activeView,
  laptopPowered,
  soundOn,
  theme,
  onViewChange,
  onPowerToggle,
  onSoundToggle,
  onCycleTheme,
}) => {
  const [copied, setCopied] = useState(false);
  const palette = STUDIO_THEMES[theme];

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
                title={`Focus ${v.label} (key ${v.keyHint})`}
              >
                {v.icon}
                <span className="cam-label">{v.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="controls-icon-btn"
          onClick={onCycleTheme}
          title={`Studio lighting: ${palette.label} (click to cycle)`}
          aria-label={`Studio lighting: ${palette.label}. Click to cycle theme`}
        >
          <span
            className="controls-theme-dot"
            style={{
              background: palette.bright,
              boxShadow: `0 0 10px ${palette.primary}`,
            }}
          />
        </button>

        <button
          type="button"
          className={`controls-icon-btn${soundOn ? " is-on" : ""}`}
          onClick={onSoundToggle}
          title={soundOn ? "Mute key clicks" : "Enable mechanical key clicks"}
          aria-label={soundOn ? "Mute key clicks" : "Enable mechanical key clicks"}
          aria-pressed={soundOn}
        >
          {soundOn ? <FaVolumeUp aria-hidden /> : <FaVolumeMute aria-hidden />}
        </button>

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

export default memo(CameraControlsUI);
