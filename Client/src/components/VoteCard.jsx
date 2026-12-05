import React, { useState } from 'react';
import SquidAvatar from './SquidAvatar';

export default function VoteCard({ vote, username, rivalMarker = null }) {
  const [failedArtwork, setFailedArtwork] = useState(null);
  const artwork = vote.playercard?.image_url;
  const isCurrentUser = vote.username === username;
  const rivalry = rivalMarker === 'twin' ? 'Pick twin' : rivalMarker === 'nemesis' ? 'Nemesis' : null;

  return (
    <div className="fight-voter">
      {artwork && artwork !== failedArtwork && (
        <img className="fight-voter__art" src={artwork} alt="" loading="lazy" decoding="async"
          onError={() => setFailedArtwork(artwork)} />
      )}
      <div className="fight-voter__identity">
        <span className={`squid-avatar-dense-host${isCurrentUser ? ' squid-avatar-dense-host--current' : ''}`} aria-hidden="true">
          <SquidAvatar config={vote.avatar_config} className="squid-avatar--dense" title={`${vote.username} avatar`}
            animated reaction={rivalMarker} />
        </span>
        <div className="fight-voter__text">
          <strong>{vote.username}</strong>
          {(isCurrentUser || rivalry || vote.is_bot) && (
            <span>{[isCurrentUser && 'You', rivalry, vote.is_bot && 'AI'].filter(Boolean).join(' · ')}</span>
          )}
        </div>
      </div>
    </div>
  );
}
