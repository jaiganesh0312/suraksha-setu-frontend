export default function Bridge() {
  return (
    <svg
      className="bridge"
      viewBox="0 0 600 156"
      aria-hidden="true"
      fill="currentColor"
    >
      <defs>
        <path
          id="pine"
          d="M0 0l-3 9 2-1-4 8 3-1-5 9 6-1v5h2v-5l6 1-5-9 3 1-4-8 2 1Z"
        />
        <g id="bank">
          <path opacity=".13" d="M5 121Q60 110 100 80T193 88L271 123Z" />
          <path opacity=".26" d="M20 123L95 98Q124 83 155 102T240 124Z" />
          <path d="M30 124Q78 120 112 110Q136 105 170 121L191 125Z" />
          {Array.from({ length: 32 }, (_, i) => {
            const h = Number(
              (
                (0.2 + Math.sin(i * 7) ** 2) *
                Math.sin((i / 32) * Math.PI)
              ).toFixed(3),
            );
            return (
              <use
                key={i}
                href="#pine"
                transform={`translate(${51 + i * 4} ${123 - h * 35}) scale(${h})`}
              />
            );
          })}
          <path d="M75 128h102l-65 2zm44 6h80l-48 1zm56 6h40l-28 1zM28 127h35v1H28z" />
        </g>
        <g id="tower">
          <path d="M-8 125v-5h3V35l2-6h6l2 6v85h3v5M-7 39h14v3H-7M-7 94h14v4H-7" />
          <path stroke="var(--paper)" d="M1 44v48m0 9v16" />
        </g>
      </defs>
      <circle className="sun" cx="328" cy="76" r="43" fill="var(--accent)" />
      <use href="#bank" />
      <use href="#bank" transform="translate(600 0) scale(-1 1)" />
      <path d="M121 100Q300 93 479 100v4Q300 97 121 104Z" />
      <use href="#tower" x="206" />
      <use href="#tower" x="394" />
      <g fill="none" stroke="currentColor">
        <path
          strokeWidth="2"
          d="M124 101Q174 85 206 37Q300 135 394 37Q426 85 476 101"
        />
        {Array.from({ length: 43 }, (_, i) => {
          const x = (i - 21) * 8,
            d = Math.abs(x);
          return (
            <path
              key={i}
              strokeWidth=".9"
              d={`M${300 + x} ${d < 94 ? 86 - 49 * (x / 94) ** 2 : 37 + (d - 94) * 0.79}V99`}
            />
          );
        })}
        <path
          className="birds"
          strokeWidth="1.7"
          d="M234 29q7-1 11 5 2-7 10-9m-3 19q5 0 8 4 2-5 7-6m104-23q6-1 10 4 2-6 8-7"
        />
      </g>
      {Array.from({ length: 39 }, (_, i) => (
        <rect
          key={i}
          x={180 + ((i * 47) % 232)}
          y={125 + ((i * 13) % 25)}
          width={6 + ((i * 11) % 40)}
          height="1.3"
          opacity=".55"
        />
      ))}
      <path
        fill="var(--accent)"
        d="M288 126h80l-35 3zm13 6h56l-29 3zm6 6h39l-22 2zm10 6h23l-12 2z"
      />
    </svg>
  );
}
