import { useEffect, useState } from "react";
import styles from "./meetingTile.module.css";
import { getCharacterAvatarVoting } from "../utils/characterAvatar.js";

const playerIcon = "/assets/meeting/pfp.png";
const voteIcon = "/assets/meeting/voted.png";
const ivotedIcon = "/assets/meeting/ivoted.png";
const cancelIcon = "/assets/meeting/cancel.png";
const confirmIcon = "/assets/meeting/confirm.png";
const deadIcon = "/assets/meeting/deaded.png";

export default function MeetingTile({
  player,
  votes = [],
  currentPlayerId,
  canVote = false,
  selected = false,
  onSelect,
  onCancel,
  onConfirm,
}) {
  const [avatar, setAvatar] = useState(playerIcon);
  const isLocalPlayer =
    currentPlayerId != null && String(player.id) === String(currentPlayerId);
  const isAlive = player.isAlive !== false;

  // Không cho vote bản thân, người đã chết hoặc sau khi đã gửi phiếu.
  const canInteract = canVote && isAlive && !isLocalPlayer;
  const isLocalImposter = isLocalPlayer && player.isImposter === true;

  const nameStyle = isLocalImposter
    ? {
        color: "#ff3333",
        fontWeight: 900,
        textShadow: "0 0 8px rgba(255,0,0,0.7)",
      }
    : isLocalPlayer
      ? { color: "#1e90ff", fontWeight: 900, fontSize: "1.25rem" }
      : { color: "#000" };

  const tileDeadStyle = isAlive
    ? {}
    : {
        backgroundColor: "#d9d9d9",
        borderColor: "#888",
        cursor: "not-allowed",
      };
  const avatarDeadStyle = isAlive ? {} : { filter: "grayscale(100%)" };

  useEffect(() => {
    let cancelled = false;
    async function loadAvatar() {
      try {
        const coloredAvatar = await getCharacterAvatarVoting(player.color);
        if (!cancelled) setAvatar(coloredAvatar);
      } catch (error) {
        console.error("Failed to load player avatar:", error);
        if (!cancelled) setAvatar(playerIcon);
      }
    }
    loadAvatar();
    return () => {
      cancelled = true;
    };
  }, [player.color]);

  const handleTileClick = () => {
    if (!canInteract) return;
    if (selected) onCancel?.();
    else onSelect?.();
  };

  const handleConfirm = (event) => {
    event.stopPropagation();
    if (!canInteract || !selected) return;
    onConfirm?.();
  };

  const handleCancel = (event) => {
    event.stopPropagation();
    onCancel?.();
  };

  const tileClasses = [
    styles.tile,
    !isAlive && styles.dead,
    isLocalPlayer && styles.ownPlayer,
    isLocalImposter && styles.imposter,
    selected && styles.selected,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={tileClasses}
      style={tileDeadStyle}
      onClick={handleTileClick}
      aria-disabled={!canInteract}
    >
      <div className="flex flex-row">
        <div className={styles.playerIcon} style={{ position: "relative" }}>
          <img
            src={avatar}
            alt={`${player.name} Avatar`}
            className={styles.iconImage}
            style={avatarDeadStyle}
          />
          {!isAlive && (
            <img
              src={deadIcon}
              alt="Dead Icon"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                pointerEvents: "none",
              }}
            />
          )}
          {player.voted && (
            <img
              src={ivotedIcon}
              alt="I Voted Icon"
              className={styles.ivoted}
            />
          )}
        </div>

        <div className={styles.textContainer}>
          <div className={styles.name} style={nameStyle}>
            {player.name}
          </div>
          <div className={styles.votesContainer}>
            {votes.map((vote) => (
              <div key={vote.id} className={styles.vote}>
                <img
                  src={voteIcon}
                  alt="Vote Icon"
                  className={styles.voteImage}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {selected && canInteract && (
        <div
          className="flex justify-between items-center max-w-[60px]"
          onClick={(event) => event.stopPropagation()}
        >
          <img
            src={confirmIcon}
            alt="Confirm Icon"
            className="h-1/2 cursor-pointer"
            onClick={handleConfirm}
          />
          <img
            src={cancelIcon}
            alt="Cancel Icon"
            className="h-1/2 cursor-pointer"
            onClick={handleCancel}
          />
        </div>
      )}
    </div>
  );
}
