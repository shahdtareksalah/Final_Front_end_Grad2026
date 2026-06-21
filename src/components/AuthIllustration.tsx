import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

const CREAM     = '#EAE0CF'; // Light Cream — skin, head, arms
const SEC_BLUE  = '#4B5694'; // Secondary Blue — jacket/torso
const DEEP_BLUE = '#111844'; // Primary Deep Blue — outlines & details

/**
 * Decorative character illustration used on the Login / Sign Up header.
 * Updated to match the tech-oriented color palette.
 */
export function AuthIllustration({ size = 130 }: { size?: number }) {
  const height = size * 1.25;

  return (
    <Svg width={size} height={height} viewBox="0 0 140 175">
      {/* lowered arm + hand (Light Cream skin) */}
      <Line x1="46" y1="98" x2="20" y2="142" stroke={CREAM} strokeWidth={15} strokeLinecap="round" />
      <Circle cx="18" cy="148" r="10" fill={CREAM} stroke={DEEP_BLUE} strokeWidth={2} />

      {/* torso (Secondary Blue jacket) */}
      <Rect x="38" y="80" width="64" height="72" rx="30" fill={SEC_BLUE} stroke={DEEP_BLUE} strokeWidth={2.5} />

      {/* raised arm, bent, ending in a thumbs-up (Light Cream skin) */}
      <Line x1="92" y1="92" x2="112" y2="60" stroke={CREAM} strokeWidth={15} strokeLinecap="round" />
      <Line x1="112" y1="60" x2="116" y2="34" stroke={CREAM} strokeWidth={14} strokeLinecap="round" />
      <Circle cx="117" cy="28" r="13" fill={CREAM} stroke={DEEP_BLUE} strokeWidth={2} />
      <Rect x="108" y="8" width="9" height="20" rx="4.5" fill={CREAM} stroke={DEEP_BLUE} strokeWidth={2} />

      {/* neck (Light Cream) */}
      <Rect x="60" y="60" width="18" height="16" fill={CREAM} stroke={DEEP_BLUE} strokeWidth={2} />

      {/* head (Light Cream) */}
      <Circle cx="69" cy="40" r="32" fill={CREAM} stroke={DEEP_BLUE} strokeWidth={2.5} />

      {/* hair tuft (Deep Blue) */}
      <Path d="M48,16 Q60,2 84,10" stroke={DEEP_BLUE} strokeWidth={2.5} fill="none" strokeLinecap="round" />

      {/* eyebrow (Deep Blue) */}
      <Line x1="50" y1="36" x2="64" y2="33" stroke={DEEP_BLUE} strokeWidth={2.5} strokeLinecap="round" />

      {/* eyes (Deep Blue) */}
      <Circle cx="54" cy="44" r="2.3" fill={DEEP_BLUE} />
      <Circle cx="72" cy="42" r="2.3" fill={DEEP_BLUE} />

      {/* smile (Deep Blue) */}
      <Path d="M52,54 Q63,61 74,54" stroke={DEEP_BLUE} strokeWidth={2.2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
