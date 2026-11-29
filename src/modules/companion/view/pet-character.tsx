import type { ReactNode } from 'react';
import type { CompanionPet } from '../contract';

type Species = Exclude<CompanionPet, 'qiqi'>;
type Character = {
  shell: [light: string, middle: string, shade: string];
  fin: [light: string, shade: string];
  face: [light: string, shade: string];
  ink: string;
  blush: string;
  tail: string;
  feet: [left: string, right: string];
  torso: string;
  chest: string;
  head: string;
  mask: string;
  ears: [left: string, right: string];
  innerEars: [left: string, right: string];
  arms: [left: string, right: string];
  markings: ReactNode;
  emblem: ReactNode;
  eyeRadius: number;
  mouth: string;
};

const characters: Record<Species, Character> = {
  lianlian: {
    shell: ['#c8f7ed', '#81d7cf', '#4ca9b7'],
    fin: ['#90ddd5', '#38869b'],
    face: ['#effdf3', '#ade3df'],
    ink: '#23596d',
    blush: '#dc99b3',
    tail: 'M133 147c12 3 21-2 25-14 4-10 14-16 22-15-7 7-4 15 3 19-13 2-16 5-23 13-8 9-20 10-31 6z',
    feet: [
      'M78 148q-12 5-16 14c-3 8 17 13 29 6l4-16z',
      'M112 151l4 17c12 6 27 3 27-3 0-7-11-14-21-16z',
    ],
    torso: 'M56 113q44-25 88 0c17 19 5 49-22 55q-22 5-44 0c-30-6-39-36-22-55z',
    chest: 'M79 132q21-17 42 0c15 12 9 27-21 28-30-1-36-16-21-28z',
    head: 'M48 78c9-20 26-32 52-31 30 0 47 13 56 32 12 24-6 49-28 52-10 2-19-1-28-1s-18 3-28 1c-22-3-36-30-24-53z',
    mask: 'M58 87c9-16 24-26 42-26s34 10 42 26c9 18-2 34-20 37-7 1-15-2-22-2s-15 3-22 2c-18-3-29-19-20-37z',
    ears: ['M65 70C45 65 45 48 49 41q19 4 25 25z', 'M114 60c8-13 9-28 0-43 20 7 30 26 16 44z'],
    innerEars: ['M53 47q9 6 16 17', 'M120 26q10 12 5 27'],
    arms: [
      'M69 125c-11-5-22-6-32 1 7 3 9 6 8 12 10 6 26 3 29-8z',
      'M130 125c11-5 21-6 31 1-7 3-9 6-8 12-10 6-26 3-29-8z',
    ],
    markings: (
      <g fill="#effff5" stroke="#65b8bd" strokeWidth="1.1">
        <circle cx="92" cy="53" r="2.6" />
        <circle cx="99" cy="56" r="1.5" />
        <circle cx="86" cy="56" r="1.1" />
      </g>
    ),
    emblem: (
      <path
        d="M89 147q6 4 11 0t11 0m-17 6q4 2 7 0t7 0"
        fill="none"
        stroke="#3f9cad"
        strokeWidth="2"
        strokeLinecap="round"
      />
    ),
    eyeRadius: 10.5,
    mouth: 'M94 111q6 7 12 0',
  },
  wanwan: {
    shell: ['#f1e8ff', '#c3aee9', '#917bc1'],
    fin: ['#d5c5f5', '#9272b8'],
    face: ['#fff8ec', '#e8d7f3'],
    ink: '#51436f',
    blush: '#d98eb9',
    tail: 'M133 146c13-7 13-19 27-20 20-2 21 21 7 28-10 5-21 3-32 8z',
    feet: [
      'M78 146c-7 2-21 11-19 19 2 8 28 10 35-2l1-13z',
      'M106 151l1 10c4 13 33 14 37 5 5-9-12-18-22-20z',
    ],
    torso: 'M61 121q39-31 77 0c20 23 3 53-37 53-41 0-58-30-40-53z',
    chest: 'M83 134c9-8 25-8 34 0 13 11 7 28-16 28-24 0-30-17-18-28z',
    head: 'M57 75c10-16 22-24 43-24s35 9 45 24c12 17 18 35 1 46-10 7-27 11-46 11s-37-4-47-11c-15-11-8-27 4-46z',
    mask: 'M100 66c-9-6-23-2-32 7-12 12-18 28-12 39 7 11 27 13 44 13s37-2 44-13c6-11 0-27-12-39-9-9-23-13-32-7z',
    ears: [
      'M68 64C53 54 51 33 53 22c2-12 10-12 18-2 9 10 13 26 9 43z',
      'M120 62c-3-16 0-36 9-48 8-10 16-8 17 5 2 14-1 34-12 46z',
    ],
    innerEars: ['M60 22q-1 20 13 34', 'M128 55q10-15 11-34'],
    arms: [
      'M69 125c-7-2-20 10-20 17 0 8 11 11 18 4q10-9 8-16z',
      'M131 125c7-2 20 10 20 17 0 8-11 11-18 4q-10-9-8-16z',
    ],
    markings: <path d="m98 75 2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#a58bc8" />,
    emblem: (
      <path
        d="M103 138c-7 1-10 11-2 14 4 2 8 1 10-1-3 6-11 8-16 3-7-7-3-16 8-16z"
        fill="#ffebaf"
        stroke="#ad87b9"
        strokeWidth="1"
      />
    ),
    eyeRadius: 8.8,
    mouth: 'M93 111q3 4 7 0 4 4 7 0',
  },
  lili: {
    shell: ['#ffd48c', '#ee9b66', '#c77155'],
    fin: ['#f8b97a', '#b46350'],
    face: ['#fff7dc', '#f4d5ad'],
    ink: '#72463f',
    blush: '#db8482',
    tail: 'M133 143c10-11 24-14 31-4s3 21-5 24c-8 2-15-4-23-5z',
    feet: [
      'M79 150c-11 1-19 10-16 16 5 9 27 6 31-2l-2-14z',
      'M109 151l-1 12c4 10 26 13 32 3 3-6-7-14-18-17z',
    ],
    torso: 'M61 118q39-29 78 0c15 24 5 53-38 53-42 0-55-28-40-53z',
    chest: 'M81 137q19-15 37 0c18 13 5 25-18 25s-34-12-19-25z',
    head: 'M57 64c11-18 25-29 43-28 25 0 45 14 55 36 8 16 7 31-1 43-12 15-34 17-54 17s-44-3-55-17c-9-12-5-35 12-51z',
    mask: 'M53 90c11-10 25-13 47-13 23 0 38 3 48 13 10 12 5 29-7 34-10 5-27 6-41 6s-31-1-41-6c-13-6-17-23-6-34z',
    ears: [
      'M66 54c-13 3-26 13-28 25-1 8 7 12 17 9l17-17z',
      'M134 55c15 3 27 11 29 23 2 9-6 13-17 10l-17-17z',
    ],
    innerEars: ['M46 79q7 3 13-2', 'M142 77q7 5 13 2'],
    arms: [
      'M70 125q-9-5-20 9c-8 11 4 20 13 13 6-4 12-11 13-17z',
      'M130 125q9-5 20 9c8 11-4 20-13 13-6-4-12-11-13-17z',
    ],
    markings: (
      <g fill="#fff3ce" stroke="#c98257" strokeWidth="1">
        <path d="M84 48c6-5 17-4 21 1 4 6-5 10-13 9-8 0-12-5-8-10z" />
        <ellipse cx="70" cy="65" rx="6.5" ry="4.2" transform="rotate(-23 70 65)" />
        <ellipse cx="121" cy="61" rx="8" ry="4.5" transform="rotate(26 121 61)" />
        <circle cx="135" cy="71" r="2.2" />
      </g>
    ),
    emblem: (
      <g fill="#aa614d">
        <path d="M92 149q1-7 8-7t8 7z" />
        <path d="M98 150h4v4q-2 2-4 0z" />
      </g>
    ),
    eyeRadius: 9.5,
    mouth: 'M95 112q5 3 10 0',
  },
};

export function PetCharacter({ pet, id }: { pet: Species; id: string }) {
  const art = characters[pet];
  const shell = `url(#${id}-shell)`;
  const fin = `url(#${id}-fin)`;
  const face = `url(#${id}-face)`;
  return (
    <>
      <defs>
        <linearGradient id={id + '-shell'} x2=".21" y2="1">
          <stop stopColor={art.shell[0]} />
          <stop offset=".62" stopColor={art.shell[1]} />
          <stop offset="1" stopColor={art.shell[2]} />
        </linearGradient>
        <linearGradient id={id + '-fin'} x2=".28" y2="1">
          <stop stopColor={art.fin[0]} />
          <stop offset="1" stopColor={art.fin[1]} />
        </linearGradient>
        <radialGradient id={id + '-face'} cx=".45" cy=".19" r=".9">
          <stop stopColor={art.face[0]} />
          <stop offset="1" stopColor={art.face[1]} />
        </radialGradient>
        <linearGradient id={id + '-iris'} x2="0" y2="1">
          <stop stopColor={art.ink} />
          <stop offset=".62" stopColor={art.ink} />
          <stop offset="1" stopColor={art.shell[2]} />
        </linearGradient>
        {(
          [
            ['L', 75],
            ['R', 125],
          ] as const
        ).map(([side, x]) => (
          <clipPath id={id + '-eye' + side} key={side}>
            <ellipse cx={x} cy="97" rx={art.eyeRadius - 0.6} ry="11.2" />
          </clipPath>
        ))}
      </defs>
      <g stroke={art.ink} strokeWidth="2.45" strokeLinejoin="round" strokeLinecap="round">
        <path data-joint="tail" d={art.tail} fill={fin} />
        <path data-joint="footL" d={art.feet[0]} fill={fin} />
        <path data-joint="footR" d={art.feet[1]} fill={fin} />
        <path d={art.torso} fill={shell} />
        <path d={art.chest} fill={face} stroke="none" />
        <g stroke="none">{art.emblem}</g>
        <g data-joint="head">
          {(['earL', 'earR'] as const).map((joint, index) => (
            <g data-joint={joint} key={joint}>
              <path d={art.ears[index]} fill={fin} />
              <path
                d={art.innerEars[index]}
                fill="none"
                stroke={art.face[0]}
                strokeWidth="2.6"
                opacity=".62"
              />
            </g>
          ))}
          <path d={art.head} fill={shell} />
          <path d={art.mask} fill={face} stroke="none" />
          {art.markings}
          <g fill={art.blush} stroke="none" opacity=".61">
            <ellipse cx="64" cy="108" rx="7" ry="3.6" transform="rotate(-12 64 108)" />
            <ellipse cx="136" cy="108" rx="7" ry="3.6" transform="rotate(12 136 108)" />
          </g>
          <g fill="none" strokeWidth="1.7">
            <path data-joint="browL" d="M69 84q6-2 11 0" />
            <path data-joint="browR" d="M120 84q5-2 11 0" />
          </g>
          {(
            [
              ['L', 75],
              ['R', 125],
            ] as const
          ).map(([side, x]) => (
            <g data-joint={'eye' + side} key={side}>
              <ellipse
                cx={x}
                cy="97"
                rx={art.eyeRadius}
                ry="11.7"
                fill={art.face[0]}
                strokeWidth="1.25"
              />
              <g clipPath={`url(#${id}-eye${side})`}>
                <g data-joint={'pupil' + side} stroke="none">
                  <ellipse cx={x} cy="97" rx="6.6" ry="9.2" fill={`url(#${id}-iris)`} />
                  <circle cx={x - 2} cy="93" r="2.6" fill="#fffdf2" />
                  <circle cx={x + 2.5} cy="101.6" r="1.15" fill={art.shell[0]} />
                </g>
              </g>
            </g>
          ))}
          <path data-joint="lids" d="M67 97q8 7 16 0m34 0q8 7 16 0" fill="none" opacity="0" />
          <path
            data-joint="smilingEyes"
            d="M66 98q9-11 18 0m32 0q9-11 18 0"
            fill="none"
            opacity="0"
            strokeWidth="2.8"
          />
          <path data-joint="mouth" d={art.mouth} fill="none" strokeWidth="1.9" />
          <g data-joint="grin" opacity="0">
            <path d="M93 111q7 2 14 0-1 9-7 9t-7-9z" fill={art.ink} strokeWidth="1.6" />
            <path d="M96 111.8q4 1 8 0l-1 3h-6z" fill="#fff9e7" stroke="none" />
          </g>
          <g data-joint="yawn" opacity="0">
            <ellipse cx="100" cy="114" rx="6.4" ry="6.6" fill={art.ink} stroke="none" />
            <ellipse cx="100" cy="117" rx="3.1" ry="1.7" fill={art.blush} stroke="none" />
          </g>
        </g>
        <path data-joint="armL" d={art.arms[0]} fill={shell} />
        <path data-joint="armR" d={art.arms[1]} fill={shell} />
      </g>
    </>
  );
}
