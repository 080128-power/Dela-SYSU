import type { PetOutfit } from '../care-contract';

export function PetBackdrop({ outfit }: { outfit?: PetOutfit }) {
  if (outfit?.background !== 'starlit-nook') return null;
  return (
    <g data-pet-background="starlit-nook">
      <ellipse cx="100" cy="146" rx="76" ry="24" fill="#9cb6ea" opacity=".24" />
      <path d="M136 34a63 63 0 1 0 47 95 65 65 0 1 1-47-95Z" fill="#fce5aa" opacity=".92" />
      <path
        d="M28 101v12m-6-6h12m134-3v9m-4.5-4.5h9M151 43v10m-5-5h10"
        stroke="#f5d998"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="53" cy="49" r="2.2" fill="#f7e0a6" />
      <circle cx="174" cy="75" r="1.6" fill="#f7e0a6" />
    </g>
  );
}

export function PetWearables({ outfit }: { outfit?: PetOutfit }) {
  return (
    <>
      {outfit?.clothing === 'mint-scarf' && (
        <g data-pet-clothing="mint-scarf" stroke="#235952" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M102 132q10 1 13 9l-2 20-6-4-4 3 1-20z" fill="#62baa5" />
          <path d="M65 117q34 12 70 0l3 10q-33 17-75 1z" fill="#8cd1b2" />
          <path d="M72 124q29 10 57 0" stroke="#d5f4d7" fill="none" strokeLinejoin="round" />
          <path d="m105 153 7 1" stroke="#dfefd9" />
        </g>
      )}
      {outfit?.decor === 'citrus-pin' && (
        <g data-pet-decor="citrus-pin" transform="rotate(-17 112 143)">
          <circle cx="112" cy="143" r="10" fill="#e6f4a4" stroke="#477447" strokeWidth="1.7" />
          <circle cx="112" cy="143" r="6.9" fill="#97c55e" stroke="#fff5b8" strokeWidth="1.2" />
          <path
            d="M112 136.5v13m-5.6-3.25 11.2-6.5m-11.2 0 11.2 6.5"
            stroke="#fff4be"
            strokeWidth="1.05"
          />
          <path d="M115 133q4-7 9-5-1 5-7 7" fill="#4e9867" stroke="#477447" strokeWidth="1.2" />
        </g>
      )}
      {outfit?.decor === 'clover-pin' && (
        <g data-pet-decor="clover-pin" stroke="#396857" strokeWidth="1.4">
          <circle cx="112" cy="143" r="10" fill="#fff0c6" />
          <path
            d="M112 145c-10 0-7-8-2-6-2-7 8-7 6 0 7-1 7 7-1 7l-1 4"
            fill="#79af8a"
            strokeLinejoin="round"
          />
        </g>
      )}
    </>
  );
}

export function PetCareProps() {
  return (
    <>
      <g data-joint="treat" opacity="0">
        <circle cx="102" cy="137" r="12" fill="#dda153" stroke="#956543" strokeWidth="1.7" />
        <path
          d="M94 134q3-5 9-5"
          fill="none"
          stroke="#f9d798"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="100" cy="138" r="1.8" fill="#956543" />
        <circle cx="106" cy="135" r="1.4" fill="#956543" />
        <circle cx="104" cy="142" r="1.3" fill="#956543" />
      </g>
      <g data-joint="kite" opacity="0">
        <path
          d="M157 87q17 20-14 45"
          fill="none"
          stroke="#586c73"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="m164 56 11 19-18 13-11-20z" fill="#f5c77c" stroke="#70634a" strokeWidth="1.65" />
        <path d="m164 56-7 32 18-13z" fill="#8fbdaa" />
        <path d="m164 57-7 31m-11-20 29 7" stroke="#70634a" strokeWidth="1" />
      </g>
    </>
  );
}
