import React from 'react';
import Svg, { Circle, Line, Path, G } from 'react-native-svg';

interface OnboardingIllustrationProps {
  width?: number;
  height?: number;
}

export function OnboardingIllustration({ width = 320, height = 400 }: OnboardingIllustrationProps) {
  const DEEP_BLUE   = '#111844'; // Primary Deep Blue — outlines, speech bubble
  const SEC_BLUE    = '#4B5694'; // Secondary Blue   — jacket, cap, shoes, accents
  const STEEL_BLUE  = '#7288AE'; // Muted Steel Blue — trousers, cuffs
  const CREAM       = '#EAE0CF'; // Light Cream       — skin, "hello" text
  const WHITE       = '#FFFFFF'; // White             — background circle

  return (
    <Svg width={width} height={height} viewBox="0 0 320 400" fill="none">
      {/* 1. Background Circle (White) */}
      <Circle cx={190} cy={200} r={115} fill={WHITE} />

      {/* 2. Speech Bubble (Primary Deep Blue) */}
      <Path
        d="M110,40 C145,40 170,50 170,62 C170,70 158,78 150,82 C152,87 154,93 154,93 C154,93 144,88 139,85 C130,86 120,86 110,86 C75,86 50,76 50,62 C50,50 75,40 110,40 Z"
        fill={DEEP_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={1.5}
      />

      {/* 3. "hello" Cursive Text (Light Cream) */}
      <G>
        <Path
          d="M93,65 C93,59 95,49 97,49 C99,49 98,65 98,65 C98,65 101,58 104,58 C107,58 105,65 105,65 M105,65 C107,65 109,62 109,59 C109,56 106,56 106,60 C106,64 109,65 111,65 M111,65 C113,65 115,56 115,50 C115,46 113,50 113,60 C113,64 115,65 117,65 M117,65 C119,65 121,56 121,50 C121,46 119,50 119,60 C119,64 121,65 124,65 M124,65 C127,65 130,62 130,59 C130,55 127,55 125,59 C124,61 126,63 128,63 C130,63 132,60 134,57"
          fill="none"
          stroke={CREAM}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>

      {/* 4. Character */}

      {/* Left Arm (Light Cream skin) */}
      <Path
        d="M189,165 C178,185 174,208 174,230 C174,234 184,234 184,230 C184,212 188,192 192,172"
        fill={CREAM}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Left Hand */}
      <Path
        d="M173,230 C170,238 171,245 171,252 C171,255 174,255 174,252 C174,248 176,248 177,252 C177,255 180,255 180,252 C180,248 182,248 183,252 C183,255 186,255 186,252 C186,246 187,242 185,230 Z"
        fill={CREAM}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Right Arm (Light Cream skin) */}
      <Path
        d="M241,165 C252,185 256,208 256,230 C256,234 246,234 246,230 C246,212 242,192 238,172"
        fill={CREAM}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right Hand */}
      <Path
        d="M257,230 C260,238 259,245 259,252 C259,255 256,255 256,252 C256,248 254,248 253,252 C253,255 250,255 250,252 C250,248 248,248 247,252 C247,255 244,255 244,252 C244,246 243,242 245,230 Z"
        fill={CREAM}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Torso / Jacket (Secondary Blue) */}
      <Path
        d="M191,148 C185,180 178,210 175,240 Q215,245 255,240 C252,210 245,180 239,148 Z"
        fill={SEC_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Zipper/Center Line */}
      <Path d="M215,148 V241.5" stroke={DEEP_BLUE} strokeWidth={2} />

      {/* Legs/Trousers (Muted Steel Blue) */}
      <Path
        d="M175,240 V350 Q195,352 215,350 Q235,352 255,350 V240 Q215,245 175,240 Z"
        fill={STEEL_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Legs separator */}
      <Path d="M215,242 V350" stroke={DEEP_BLUE} strokeWidth={2} />
      {/* Cuff lines (Secondary Blue accent) */}
      <Path d="M175,342 Q195,344 215,342" stroke={SEC_BLUE} strokeWidth={1.5} fill="none" />
      <Path d="M215,342 Q235,344 255,342" stroke={SEC_BLUE} strokeWidth={1.5} fill="none" />

      {/* Left Shoe (Secondary Blue) */}
      <Path
        d="M175,350 C171,350 169,353 171,358 L173,365 H214 V350 Z"
        fill={SEC_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M170,361 H214" stroke={DEEP_BLUE} strokeWidth={2} />

      {/* Right Shoe (Secondary Blue) */}
      <Path
        d="M216,350 V365 H257 L259,358 C261,353 259,350 255,350 Z"
        fill={SEC_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M216,361 H260" stroke={DEEP_BLUE} strokeWidth={2} />

      {/* Head / Face (Light Cream) */}
      <Path
        d="M192.5,110 V140 C192.5,145 237.5,145 237.5,140 V110 Z"
        fill={CREAM}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cap Dome (Secondary Blue) */}
      <Path
        d="M192.5,110 A 22.5 22.5 0 0 1 237.5,110 Z"
        fill={SEC_BLUE}
        stroke={DEEP_BLUE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cap Visor (Deep Blue) */}
      <Line x1={175} y1={110} x2={237.5} y2={110} stroke={DEEP_BLUE} strokeWidth={2} strokeLinecap="round" />

      {/* Collar lines (Muted Steel Blue) */}
      <Path d="M191,143 Q215,148 239,143" stroke={STEEL_BLUE} strokeWidth={1.5} fill="none" />
      <Path d="M191,147 Q215,152 239,147" stroke={STEEL_BLUE} strokeWidth={1.5} fill="none" />

      {/* Face: Eyes (White circles with Deep Blue pupils) */}
      <Circle cx={205} cy={124} r={3.2} fill={WHITE} stroke={DEEP_BLUE} strokeWidth={1.5} />
      <Circle cx={205} cy={124} r={1.2} fill={DEEP_BLUE} />
      <Circle cx={219} cy={124} r={3.2} fill={WHITE} stroke={DEEP_BLUE} strokeWidth={1.5} />
      <Circle cx={219} cy={124} r={1.2} fill={DEEP_BLUE} />

      {/* Face: Mouth */}
      <Path d="M209,132 Q212,135 215,132" stroke={DEEP_BLUE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
