import { useId } from 'react';
import type { CompanionPet } from '../contract';
import type { PetOutfit } from '../care-contract';
import { PetCharacter } from './pet-character';
import { PetBackdrop, PetCareProps, PetWearables } from './pet-wardrobe';

export const petNames: Record<CompanionPet, string> = {
  qiqi: '栖栖',
  lianlian: '涟涟',
  wanwan: '弯弯',
  lili: '栗栗',
};

export function PetArt({ pet, outfit }: { pet: CompanionPet; outfit?: PetOutfit }) {
  const id = useId();
  return (
    <svg
      className="living-pet-art"
      viewBox="0 0 200 192"
      aria-hidden="true"
      focusable="false"
      data-pet={pet}
      data-pet-skin={outfit?.skin}
    >
      <defs>
        <linearGradient id={id + '-gold'} x2=".4" y2="1">
          <stop stopColor="#ffec9e" />
          <stop offset="1" stopColor="#e4a954" />
        </linearGradient>
        <radialGradient id={id + '-ground'}>
          <stop stopColor="#143a31" stopOpacity=".3" />
          <stop offset="1" stopColor="#143a31" stopOpacity="0" />
        </radialGradient>
        <filter id={id + '-dawn'} colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values=".57 .23 .03 0 .19 .17 .53 .04 0 .06 .19 .29 .40 0 .12 0 0 0 1 0"
          />
        </filter>
      </defs>
      <PetBackdrop outfit={outfit} />
      <ellipse data-joint="shadow" cx="99" cy="176" rx="52" ry="10" fill={`url(#${id}-ground)`} />
      <g data-joint="body">
        <g filter={outfit?.skin === 'dawn-tint' ? `url(#${id}-dawn)` : undefined}>
          {pet === 'qiqi' ? <QiqiArt id={id} /> : <PetCharacter pet={pet} id={id} />}
        </g>
        <PetWearables outfit={outfit} />
        <PetProps />
        <PetCareProps />
      </g>
      <g data-joint="thought" opacity="0" fill="#eef8dd" stroke="#396557" strokeWidth="1.5">
        <circle cx="165" cy="64" r="2.5" />
        <circle cx="173" cy="55" r="4" />
        <path d="M169 40a6 6 0 0 1 5-7c2-7 13-7 16 0 9 2 9 11-1 13h-13q-7 0-7-6z" />
        <path d="M174 40h2m4 0h2m4 0h2" strokeLinecap="round" />
      </g>
      <g
        data-joint="zzz"
        opacity="0"
        fill="#316358"
        stroke="#e5f4d5"
        strokeWidth=".5"
        fontFamily="Segoe UI, sans-serif"
        fontWeight="700"
      >
        <text x="164" y="57" fontSize="11">
          z
        </text>
        <text x="173" y="46" fontSize="14">
          z
        </text>
        <text x="184" y="32" fontSize="18">
          Z
        </text>
      </g>
      <g data-joint="stars" opacity="0" fill={`url(#${id}-gold)`} stroke="#936d41" strokeWidth=".9">
        {outfit?.animation === 'constellation' && (
          <g
            data-pet-animation="constellation"
            fill="none"
            stroke="#9d80dc"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M26 129q-13-21 20-42M157 119q38-11 24-44" strokeDasharray="3 6" opacity=".8" />
            <path d="M34 135v14m-7-7h14m131-10v14m-7-7h14" />
          </g>
        )}
        <path d="M36 55q2 9 9 10-7 1-9 10-2-9-9-10 7-1 9-10z" />
        <path d="M171 65q2 10 10 11-8 2-10 11-2-9-10-11 8-1 10-11z" />
        <path d="M58 22q1 5 6 7-5 1-6 6-2-5-6-6 4-2 6-7z" />
        <path d="M144 25q2 7 7 8-5 1-7 8-1-7-7-8 6-1 7-8z" />
      </g>
    </svg>
  );
}

function QiqiArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <clipPath id={id + '-eye-left'}>
          <ellipse cx="75" cy="97" rx="9.45" ry="11.45" />
        </clipPath>
        <clipPath id={id + '-eye-right'}>
          <ellipse cx="125" cy="97" rx="9.45" ry="11.45" />
        </clipPath>
        <linearGradient id={id + '-fur'} x2=".15" y2="1">
          <stop stopColor="#e6f8d9" />
          <stop offset=".58" stopColor="#afd9a4" />
          <stop offset="1" stopColor="#78b592" />
        </linearGradient>
        <linearGradient id={id + '-leaf'} x1=".35" y1="0" x2=".74" y2="1">
          <stop stopColor="#79b983" />
          <stop offset=".55" stopColor="#418967" />
          <stop offset="1" stopColor="#235c50" />
        </linearGradient>
        <radialGradient id={id + '-cream'} cx=".48" cy=".28" r=".77">
          <stop stopColor="#fff8df" />
          <stop offset="1" stopColor="#f5e4b6" />
        </radialGradient>
        <linearGradient id={id + '-iris'} x2="0" y2="1">
          <stop stopColor="#213a37" />
          <stop offset=".48" stopColor="#2a5749" />
          <stop offset="1" stopColor="#80b778" />
        </linearGradient>
      </defs>
      <g data-joint="tail">
        <path
          d="M126 141c20 4 36-4 39-13 0-4-2-8-8-9 8-6 18-1 20 8 4 16-16 35-45 30z"
          fill={`url(#${id}-leaf)`}
          stroke="#244f42"
          strokeWidth="2.4"
        />
        <path
          d="M151 139c10-4 17-12 15-20 3-7 13-7 19-10-1 9-2 19-11 24-5 4-12 4-23 6z"
          fill="#6fae76"
          stroke="#244f42"
          strokeWidth="2"
        />
        <path
          d="M165 130q10-4 16-16"
          fill="none"
          stroke="#d6e3a5"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
      <g data-joint="footL">
        <path
          d="M79 148q-10 9-13 20c-1 5 6 8 14 7 9-1 15-4 15-8l-2-17z"
          fill={`url(#${id}-leaf)`}
          stroke="#264e42"
          strokeWidth="2.5"
        />
        <path
          d="M72 168q6-3 12-1"
          stroke="#b9d7a5"
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g data-joint="footR">
        <path
          d="M111 148l-3 18c0 5 8 9 17 9 11 0 14-5 10-10l-11-17z"
          fill={`url(#${id}-leaf)`}
          stroke="#264e42"
          strokeWidth="2.5"
        />
        <path
          d="M120 167q6-1 11 3"
          stroke="#b9d7a5"
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M73 116c-10 7-16 24-10 38 5 13 23 14 38 14 19 0 33-2 37-15 4-14-1-28-13-37z"
        fill={`url(#${id}-fur)`}
        stroke="#264e42"
        strokeWidth="2.8"
      />
      <path
        d="M82 129q15-7 31-2c11 3 16 19 10 30-5 8-31 8-42 3-9-4-7-25 1-31z"
        fill={`url(#${id}-cream)`}
      />
      <path
        d="M94 154q3 2 5 0"
        stroke="#bf9c62"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />

      <g data-joint="head">
        <g data-joint="earL">
          <path
            d="M67 64C42 57 32 42 30 22c14 1 33 9 44 26l5 12z"
            fill={`url(#${id}-leaf)`}
            stroke="#264e42"
            strokeWidth="2.6"
          />
          <path d="M65 59Q45 45 36 29q27 9 37 27z" fill="#9ccc91" />
          <path
            d="M42 35q12 15 25 22"
            fill="none"
            stroke="#d6e8ae"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
        <g data-joint="earR">
          <path
            d="M119 54c1-24 14-36 39-41-1 22-8 39-26 50z"
            fill={`url(#${id}-leaf)`}
            stroke="#264e42"
            strokeWidth="2.6"
          />
          <path d="M128 55q6-23 23-34-3 21-18 38z" fill="#a1ca86" />
          <path
            d="M131 50q6-14 15-22"
            fill="none"
            stroke="#e3edb1"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
        <path
          d="M61 57c7-7 18-12 28-13-1-3-4-6-8-8 9-1 17 2 21 8 4-5 10-7 17-6-2 2-4 5-4 7 20 4 34 14 42 30 8 16 7 34-6 47-11 11-31 15-51 15-22 0-45-4-54-20-11-18-5-44 15-60z"
          fill={`url(#${id}-fur)`}
          stroke="#264e42"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M54 98c3-18 20-24 34-17l12 5 12-5c15-7 35 0 37 17 3 16-13 29-30 32-15 2-34 2-49-4-11-4-19-17-16-28z"
          fill={`url(#${id}-cream)`}
        />
        <path
          d="M61 68q15-13 35-13m13 0 7 1"
          fill="none"
          stroke="#f6ffe7"
          strokeOpacity=".78"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M93 72q3-5 7 0-4 5-7 0zm-8 3q2-4 5-2-1 4-5 2zm20-2q3-2 5 2-4 2-5-2z"
          fill="#6ea981"
        />
        <path
          d="M137 58q3-6 7-4 3 3-1 6 6 0 7 4-1 4-8 2 2 5-1 7-4 1-6-5-4 4-8 1-2-4 5-7-5-2-3-6 4-2 8 2z"
          fill={`url(#${id}-gold)`}
          stroke="#8b643b"
          strokeWidth="1.05"
        />
        <circle cx="138" cy="63" r="2.2" fill="#fff6ce" />
        <ellipse
          cx="61"
          cy="107"
          rx="7.9"
          ry="4.1"
          fill="#ebaa98"
          opacity=".7"
          transform="rotate(-13 61 107)"
        />
        <ellipse
          cx="138"
          cy="107"
          rx="7.8"
          ry="4.1"
          fill="#ebaa98"
          opacity=".68"
          transform="rotate(13 138 107)"
        />
        <g stroke="#345045" strokeWidth="2.15" fill="none" strokeLinecap="round">
          <path data-joint="browL" d="M67 84q7-5 14-1" />
          <path data-joint="browR" d="M119 83q7-4 14 1" />
        </g>
        <g data-joint="eyeL">
          <ellipse
            cx="75"
            cy="97"
            rx="10"
            ry="12"
            fill="#fffbeb"
            stroke="#354e40"
            strokeWidth="1.4"
          />
          <g clipPath={`url(#${id}-eye-left)`}>
            <g data-joint="pupilL">
              <ellipse cx="76" cy="97" rx="6.7" ry="9.6" fill={`url(#${id}-iris)`} />
              <circle cx="78" cy="93.5" r="2.7" fill="#fffddd" />
              <circle cx="73" cy="101.9" r="1.2" fill="#d7e8c1" />
            </g>
          </g>
        </g>
        <g data-joint="eyeR">
          <ellipse
            cx="125"
            cy="97"
            rx="10"
            ry="12"
            fill="#fffbeb"
            stroke="#354e40"
            strokeWidth="1.4"
          />
          <g clipPath={`url(#${id}-eye-right)`}>
            <g data-joint="pupilR">
              <ellipse cx="124" cy="97" rx="6.7" ry="9.6" fill={`url(#${id}-iris)`} />
              <circle cx="126" cy="93.5" r="2.7" fill="#fffddd" />
              <circle cx="121" cy="101.9" r="1.2" fill="#d7e8c1" />
            </g>
          </g>
        </g>
        <g
          data-joint="lids"
          opacity="0"
          stroke="#345045"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        >
          <path d="M66 97q9 8 18 0m32 0q9 8 18 0" />
        </g>
        <g
          data-joint="smilingEyes"
          stroke="#345045"
          strokeWidth="2.8"
          fill="none"
          strokeLinecap="round"
          opacity="0"
        >
          <path d="M66 98q9-11 18 0m32 0q9-11 18 0" />
        </g>
        <path d="M96 105q4-2 8 0-1 4-4 4t-4-4z" fill="#527157" />
        <path
          data-joint="mouth"
          d="M92 113q4 4 8 0 4 4 8 0"
          stroke="#415746"
          strokeWidth="1.85"
          fill="none"
          strokeLinecap="round"
        />
        <g data-joint="yawn" opacity="0">
          <ellipse cx="100" cy="116" rx="8" ry="7" fill="#775352" />
          <path d="M95 119q5-4 10 0-5 5-10 0" fill="#eaa28f" />
        </g>
      </g>
      <g data-joint="armL">
        <path
          d="M68 126c-8 0-17 13-22 17-5 4 0 10 7 8 8-3 17-10 21-19z"
          fill={`url(#${id}-fur)`}
          stroke="#264e42"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="m52 144 4 2m1-5 4 2"
          stroke="#669477"
          fill="none"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>
      <g data-joint="armR">
        <path
          d="M130 125c8 0 17 13 22 17 5 4 1 11-7 8-9-3-17-11-21-19z"
          fill={`url(#${id}-fur)`}
          stroke="#264e42"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="m143 143 3-3m1 6 4-2"
          stroke="#669477"
          fill="none"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}

function PetProps() {
  return (
    <>
      <g data-joint="computer" opacity="0">
        <path
          d="M67 144h65l-6 18H73z"
          fill="#f0d0a1"
          stroke="#524b38"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="m74 130 52 0 6 24H68z"
          fill="#426b65"
          stroke="#254b42"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="m89 141 5 4 4-7m5 7h8"
          fill="none"
          stroke="#f0d48d"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          data-joint="typing"
          d="M82 131h8m20 0h8"
          fill="none"
          stroke="#f4efb8"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
      <g data-joint="cup" opacity="0">
        <path d="M149 129h6c8 0 6 10-1 10h-4" fill="none" stroke="#28565b" strokeWidth="2.2" />
        <path
          d="M128 126h24l-3 18q-8 5-18 0z"
          fill="#c2e9e5"
          stroke="#28565b"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M133 136q7 3 14 0"
          fill="none"
          stroke="#6fbec1"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <ellipse
          cx="140"
          cy="126"
          rx="12"
          ry="3.3"
          fill="#effff1"
          stroke="#28565b"
          strokeWidth="1.8"
        />
      </g>
      <g data-joint="book" opacity="0">
        <rect
          x="137"
          y="110"
          width="20"
          height="25"
          rx="4"
          fill="#f8d993"
          stroke="#765b38"
          strokeWidth="2"
          transform="rotate(12 146 121)"
        />
        <path
          d="m142 118 9 2m-10 3 8 2"
          fill="none"
          stroke="#9f723c"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}
