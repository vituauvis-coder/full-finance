import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    airportLabel,
    resolveAirportLabelFromQuery,
    searchAirportsCatalog
} from '@motor/viagens/airports-catalog.js';
import { searchAirports, type AirportHit } from '../../api/trips';

type Props = {
    label: string;
    value: string;
    onChange: (value: string) => void;
    className?: string;
};

function rowCopy(h: AirportHit) {
    const city = h.city?.trim() || '';
    const name = h.name?.trim() || '';
    const title = city && city.length < 32 ? city : name || city;
    const sub = [name && name !== title ? name : null, h.country].filter(Boolean).join(' · ');
    return { title, sub };
}

export function AirportSuggestField({ label, value, onChange, className }: Props) {
    const id = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [hits, setHits] = useState<AirportHit[]>([]);
    const [box, setBox] = useState<DOMRect | null>(null);

    useEffect(() => {
        const q = value.trim();
        if (q.length < 1) {
            setHits([]);
            return;
        }
        const local = searchAirportsCatalog(q, 6).map((a) => ({
            iata: a.iata,
            name: a.name,
            city: a.city,
            country: a.country,
            label: airportLabel(a),
            kind: 'airport'
        }));
        setHits(local);
        if (local.length >= 4 || q.length < 2) return;
        const t = setTimeout(() => {
            void searchAirports(q)
                .then((res) => {
                    const extra = res.hits ?? [];
                    const seen = new Set(local.map((h) => h.label.toLowerCase()));
                    const merged = [...local];
                    for (const hit of extra) {
                        if (seen.has(hit.label.toLowerCase())) continue;
                        seen.add(hit.label.toLowerCase());
                        merged.push(hit);
                    }
                    setHits(merged.slice(0, 8));
                })
                .catch(() => undefined);
        }, 280);
        return () => clearTimeout(t);
    }, [value]);

    useEffect(() => {
        if (!open) {
            setBox(null);
            return;
        }
        const update = () => setBox(inputRef.current?.getBoundingClientRect() ?? null);
        update();
        window.addEventListener('scroll', update, true);
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('scroll', update, true);
            window.removeEventListener('resize', update);
        };
    }, [open, hits.length, value]);

    const suggest =
        open && hits.length > 0 && box
            ? createPortal(
                  <ul
                      className="voos-suggest voos-suggest--portal"
                      role="listbox"
                      style={{
                          top: box.bottom + 4,
                          left: box.left,
                          width: Math.max(box.width, 264)
                      }}
                  >
                      {hits.map((h) => {
                          const { title, sub } = rowCopy(h);
                          return (
                              <li key={`${h.iata ?? ''}-${h.label}`}>
                                  <button
                                      type="button"
                                      className={h.iata ? undefined : 'is-plain'}
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                          onChange(h.label);
                                          setOpen(false);
                                      }}
                                  >
                                      {h.iata ? <b>{h.iata}</b> : null}
                                      <span>
                                          <strong>{title}</strong>
                                          {sub ? <small>{sub}</small> : null}
                                      </span>
                                  </button>
                              </li>
                          );
                      })}
                  </ul>,
                  document.body
              )
            : null;

    return (
        <label className={['voos-field', className].filter(Boolean).join(' ')}>
            <span>{label}</span>
            <input
                ref={inputRef}
                id={id}
                className="viagens-field"
                value={value}
                autoComplete="off"
                onChange={(e) => {
                    onChange(e.target.value);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => {
                    setTimeout(() => {
                        setOpen(false);
                        const resolved = resolveAirportLabelFromQuery(value);
                        if (resolved && resolved !== value) onChange(resolved);
                    }, 180);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && hits[0]) {
                        e.preventDefault();
                        onChange(hits[0].label);
                        setOpen(false);
                    }
                }}
            />
            {suggest}
        </label>
    );
}
