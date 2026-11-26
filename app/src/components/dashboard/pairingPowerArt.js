import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export default function PairingPowerArt({ style }) {
  return <Svg viewBox="0 0 694 366" width="100%" height="100%" style={style} accessible={false}>
    <Rect width="694" height="366" fill="#FFFFFF" />
    <Path fill="none" stroke="#343944" strokeWidth="2.5" d="M407 228c58 13 85 42 128 26 22-8 31-30 41-61m-169 43c58 14 86 43 130 26 25-10 38-35 46-68" />
    <Path fill="#FFF" stroke="#343944" strokeWidth="2" strokeLinejoin="round" d="M557 92l5-4 60 20v95l-6 3-59-23z M557 92l59 20v94m0-94 6-4 M570 118l33 11v40l-33-11z M576 143v-7m10 10v-7 M576 171l14-13 13 5v17l-17 13-15-6z M576 171l10 5 17-13m-17 13v17" />
    <Path fill="#FFF" stroke="#343944" strokeWidth="2" d="M216 285q-8 23 9 20l10-8m62 27q4 21 18 15l10-11m58-44q14 23 22 7l-2-17" />
    <Path fill="#FFF" stroke="#343944" strokeWidth="2.5" strokeLinejoin="round" d="M206 96q0-9 13-16l55-32q14-8 30-4l87 27q17 5 17 18v179q0 13-15 23l-60 34q-13 7-36 1l-76-25q-15-5-15-19z M207 97q2 13 17 19l74 23q20 7 36-1l59-36q13-7 15-14 M206 190q1 13 17 20l74 25q17 6 37-3l6-3v93" />
    <Path fill="#F3F4F5" stroke="#343944" strokeWidth="1.8" d="M255 77l36-21q9-5 18-2l66 23q12 4 4 11l-35 21q-9 6-20 2l-70-24q-9-3 1-10z" />
    {Array.from({ length: 7 }, (_, i) => <Path key={i} stroke="#343944" strokeWidth="1.6" strokeLinecap="round"
      d={'M ' + (255 + i * 6) + ' ' + (83 - i * 3.5) + ' l 68 23'} />)}
    <Path fill="#FFFFFF" stroke="#343944" strokeWidth="2" d="M244 236q1-9 7-4l3 5v45q-1 7-6 3l-4-5z" />
    <Path fill="#FFFFFF" stroke="#343944" strokeWidth="2.4" d="M81 183q-2-10 8-13l50-8q12-2 14 10l19 128q2 12-9 14l-52 9q-10 1-12-9z M86 184q-1-7 5-9l47-8q9-1 10 7l19 128q1 7-6 8l-49 8q-8 1-9-7z M101 174l31-5" />
    <Path stroke="#343944" strokeWidth="1.6" d="M170 67l71 32" />
    <Circle cx="126" cy="73" r="54" fill="#FFFFFF" stroke="#343944" strokeWidth="2" />
    <Path fill="#26C6BF" stroke="#343944" strokeWidth="1.6" d="M110 62q5-5 13-2l18 7q9 3 8 11-2 9-11 8l-24-7q-13-4-10-11z" />
    <Path fill="#318EFA" d="M128 63l13 5q8 3 7 10-2 8-10 7l-21-6z M247 96l13 3q7 2 5 7-1 5-9 3l-13-4z" />
    <Path fill="none" stroke="#20BEB8" strokeWidth="2.6" strokeLinecap="round" d="M120 42v10m-17-6 5 9M87 65l10 3m-7 15 8-4m9 15 5-7m129 12-4-3m3 10-5 1" />
    <Path fill="none" stroke="#378FFC" strokeWidth="2.6" strokeLinecap="round" d="M138 44l-3 9m18 1-6 7m18 5-9 4m7 17-9-4m-6 19-3-9m-16 13v-10m140 10 5 2m-8 5 4 3" />
  </Svg>;
}
