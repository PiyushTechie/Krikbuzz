import { useEffect, useState } from 'react';
import { apiUrl } from '../lib/api';

interface PlayerEntry {
  name: string;
  role: string;
  isChanged?: boolean;
  isSub?: boolean;
}

interface Props {
  teamA: string;
  teamB: string;
}

const IND_XI: PlayerEntry[] = [
  { name: 'R. Sharma (C)', role: 'Batter' },
  { name: 'S. Gill', role: 'Batter' },
  { name: 'V. Kohli', role: 'Batter' },
  { name: 'S. Yadav', role: 'Batter' },
  { name: 'H. Pandya', role: 'Batting Allrounder' },
  { name: 'R. Jadeja', role: 'Bowling Allrounder' },
  { name: 'K. Rahul (WK)', role: 'WK-Batter' },
  { name: 'A. Patel', role: 'Bowling Allrounder', isChanged: true },
  { name: 'J. Bumrah', role: 'Bowler' },
  { name: 'M. Shami', role: 'Bowler' },
  { name: 'K. Yadav', role: 'Bowler', isSub: true },
];

const AUS_XI: PlayerEntry[] = [
  { name: 'T. Head', role: 'Batter' },
  { name: 'D. Warner', role: 'Batter' },
  { name: 'M. Marsh', role: 'Batting Allrounder' },
  { name: 'S. Smith', role: 'Batter', isChanged: true },
  { name: 'G. Maxwell', role: 'Batting Allrounder' },
  { name: 'M. Stoinis', role: 'Batting Allrounder' },
  { name: 'J. Inglis (WK)', role: 'WK-Batter' },
  { name: 'P. Cummins (C)', role: 'Bowler' },
  { name: 'M. Starc', role: 'Bowler' },
  { name: 'A. Zampa', role: 'Bowler' },
  { name: 'J. Hazlewood', role: 'Bowler', isSub: true },
];

const IND_BENCH: PlayerEntry[] = [
  { name: 'R. Pant', role: 'WK-Batter' },
  { name: 'A. Singh', role: 'Bowler' },
  { name: 'M. Siraj', role: 'Bowler' },
];

const AUS_BENCH: PlayerEntry[] = [
  { name: 'M. Wade', role: 'WK-Batter' },
  { name: 'N. Ellis', role: 'Bowler' },
  { name: 'T. David', role: 'Batter' },
];

const IND_STAFF: PlayerEntry[] = [{ name: 'G. Gambhir', role: 'Head Coach' }];
const AUS_STAFF: PlayerEntry[] = [{ name: 'A. McDonald', role: 'Head Coach' }];

function baseName(name: string): string {
  return name.replace(/\([^)]*\)/g, '').trim();
}

function Avatar({
  name,
  photoUrl,
  isSub,
  side,
}: {
  name: string;
  photoUrl?: string;
  isSub?: boolean;
  side: 'left' | 'right';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = baseName(name)
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative shrink-0">
      {photoUrl && !imgFailed ? (
        <img
          src={photoUrl}
          alt={baseName(name)}
          onError={() => setImgFailed(true)}
          className="h-10 w-10 rounded-full border border-slate-200 bg-slate-100 object-cover object-top"
        />
      ) : (
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-[11px] font-bold text-slate-600">
          {initials}
        </div>
      )}
      {isSub && (
        <span
          title="Subbed In / Impact Player"
          className={`absolute -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#4caf50] text-[9px] font-bold text-white ring-2 ring-white ${
            side === 'left' ? '-left-0.5' : '-right-0.5'
          }`}
        >
          ⇄
        </span>
      )}
    </div>
  );
}

function SquadSection({
  title,
  left,
  right,
  photos,
}: {
  title: string;
  left: PlayerEntry[];
  right: PlayerEntry[];
  photos: Record<string, string>;
}) {
  const maxLen = Math.max(left.length, right.length);
  const rows = Array.from({ length: maxLen }, (_, i) => ({ l: left[i], r: right[i] }));

  return (
    <div>
      <h3 className="border-b border-slate-100 py-3 text-center text-[15px] font-bold text-slate-900">
        {title}
      </h3>
      <div className="divide-y divide-slate-100">
        {rows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-2 divide-x divide-slate-100">
            <div
              className={`flex items-center gap-3 px-4 py-2.5 ${
                row.l?.isChanged ? 'bg-[#e8f8f3]' : 'bg-white'
              }`}
            >
              {row.l && (
                <>
                  <Avatar
                    name={row.l.name}
                    photoUrl={photos[baseName(row.l.name)]}
                    isSub={row.l.isSub}
                    side="left"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-slate-900">
                      {row.l.name}
                      {row.l.isChanged && (
                        <span className="ml-1.5 text-[10px] text-[#009270]">▲</span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{row.l.role}</p>
                  </div>
                </>
              )}
            </div>

            <div
              className={`flex items-center justify-end gap-3 px-4 py-2.5 text-right ${
                row.r?.isChanged ? 'bg-[#e8f8f3]' : 'bg-white'
              }`}
            >
              {row.r && (
                <>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-slate-900">
                      {row.r.isChanged && (
                        <span className="mr-1.5 text-[10px] text-[#009270]">▲</span>
                      )}
                      {row.r.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{row.r.role}</p>
                  </div>
                  <Avatar
                    name={row.r.name}
                    photoUrl={photos[baseName(row.r.name)]}
                    isSub={row.r.isSub}
                    side="right"
                  />
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SquadsPanel({ teamA, teamB }: Props) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const shortA = teamA.slice(0, 3).toUpperCase();
  const shortB = teamB.slice(0, 3).toUpperCase();

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/players/photos'))
      .then((r) => r.json())
      .then((data: { photos?: Record<string, string> }) => {
        if (active && data.photos) setPhotos(data.photos);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <section aria-label="Match squads" className="overflow-hidden rounded border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between rounded bg-[#e6f7f2] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <img
            src="https://flagcdn.com/w40/in.png"
            alt={`${teamA} flag`}
            className="h-[18px] w-[26px] rounded-[2px] border border-slate-200 object-cover"
          />
          <span className="text-[14px] font-bold text-slate-900">{shortA}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[14px] font-bold text-slate-900">{shortB}</span>
          <img
            src="https://flagcdn.com/w40/au.png"
            alt={`${teamB} flag`}
            className="h-[18px] w-[26px] rounded-[2px] border border-slate-200 object-cover"
          />
        </div>
      </div>

      <div className="mt-2">
        <SquadSection title="Playing XI" left={IND_XI} right={AUS_XI} photos={photos} />
        <SquadSection title="Bench" left={IND_BENCH} right={AUS_BENCH} photos={photos} />
        <SquadSection title="Support Staff" left={IND_STAFF} right={AUS_STAFF} photos={photos} />
      </div>

      <div className="mt-4 overflow-hidden rounded border border-slate-200">
        <div className="bg-[#e6f7f2] px-4 py-2 text-center text-[12px] font-bold text-slate-900">
          Legend
        </div>
        <div className="space-y-2.5 px-4 py-3 text-[12px] text-slate-700">
          <div className="flex items-center gap-3">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#4caf50] text-[10px] font-bold text-white">
              ⇄
            </span>
            <span>Subbed In (Impact player / Concussion substitute etc.)</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-5 w-5 items-center justify-center text-[11px] font-bold text-[#009270]">
              ▲
            </span>
            <span>Playing XI Changes (compared to previous match)</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-5 text-center text-[11px] font-bold text-slate-900">(C)</span>
            <span>Captain · <strong>(WK)</strong> Wicketkeeper</span>
          </div>
        </div>
      </div>
    </section>
  );
}
