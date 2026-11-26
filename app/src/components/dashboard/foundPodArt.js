import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export default function FoundPodArt({ color }) {
  return <Svg viewBox="91 0 375 544" width="100%" height="100%" accessible={false}>
    <Path stroke={color} strokeWidth="4" strokeLinejoin="round" fill="none"
      d="M110 79Q106 61 162 36l54-23q33-13 75-2l115 29q46 12 45 31l7 331q1 16-12 35l-19 18q-4 25-29 39l-54 28q-37 19-85 8l-104-44q-30-14-36-37-21-18-21-38z
      M110 79q0 23 57 39l94 28q35 12 72-3l79-36q36-17 39-36
      M121 73q-7 17 41 30l106 33q30 10 65-6l76-34q33-16 31-26-3-13-37-23L288 19q-37-10-70 4l-56 24q-34 15-41 26z
      M137 79q0-12 35-29l47-21q32-13 67-4l111 28q30 8 31 18 0 10-27 22l-70 33q-30 14-64 5l-100-31q-31-9-30-21z
      M105 288q30 27 77 41l81 27q46 14 81-2l109-63
      M103 300q31 26 77 40l81 27q47 14 84-3l109-64
      M365 131l5 325q1 22 15 22 M99 409q17 32 69 55l91 34q45 14 83-3l85-40
      M119 450q22 25 64 42l81 30q39 10 76-6l65-30
      M381 145v8m4 14c-14 1-22 23-13 32 12 12 27-11 21-25-2-5-5-7-8-7z
      M385 174c-8 2-14 16-8 20 7 5 15-11 12-17z" />
    {Array.from({ length: 27 }, (_, index) => {
      const row = Math.floor(index / 7);
      return <Circle key={index} cx={243 + index % 7 * 10 + (row % 2) * 5} cy={62 + row * 6}
        r={2.4} fill={color} opacity={0.62} />;
    })}
    <Path d="m191 164 6-5 8 4 1 8-6 5-7-4z m-9 287 8-7 7 3 4 15-8 6-9-5z m197-2 5-13 26-22 10-2 5 13-27 25-12 8z"
      fill="none" stroke={color} strokeWidth="2" />
  </Svg>;
}
