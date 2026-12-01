import { useEffect, useMemo, useState } from 'react';
import { formatClockInZone } from '@motor/viagens/trip-diary-feed.js';

export type TripFeedClockZone = {
    id: string;
    label: string;
    flag: string;
    timeZone: string;
    latitude?: number;
    longitude?: number;
};

type WeatherSnapshot = {
    temperature: number;
    humidity?: number;
    summary: string;
};

function formatDateInZone(now: Date, timeZone: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
        timeZone,
        weekday: 'short',
        day: 'numeric',
        month: 'short'
    }).format(now);
}

function weatherCodeLabel(code: number): string {
    if (code === 0) return 'Céu limpo';
    if (code <= 3) return 'Parcialmente nublado';
    if (code === 45 || code === 48) return 'Neblina';
    if (code <= 57) return 'Garoa';
    if (code <= 67) return 'Chuva';
    if (code <= 77) return 'Neve';
    if (code <= 82) return 'Pancadas de chuva';
    if (code <= 86) return 'Neve';
    if (code >= 95) return 'Tempestade';
    return 'Tempo variável';
}

async function fetchOpenMeteo(lat: number, lon: number): Promise<WeatherSnapshot | null> {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,weather_code');
    url.searchParams.set('timezone', 'auto');
    const ctrl = new AbortController();
    const timeout = window.setTimeout(() => ctrl.abort(), 12_000);
    let res: Response;
    try {
        res = await fetch(url.toString(), { signal: ctrl.signal });
    } finally {
        window.clearTimeout(timeout);
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
        current?: { temperature_2m?: number; relative_humidity_2m?: number; weather_code?: number };
    };
    const c = data.current;
    if (!c || c.temperature_2m == null) return null;
    return {
        temperature: c.temperature_2m,
        humidity: c.relative_humidity_2m,
        summary: weatherCodeLabel(c.weather_code ?? -1)
    };
}

type Props = {
    zones: TripFeedClockZone[];
};

export function TripFeedZoneModules({ zones }: Props) {
    const [now, setNow] = useState(() => new Date());
    const [activeId, setActiveId] = useState(() => zones[0]?.id ?? '');
    const [weatherById, setWeatherById] = useState<Record<string, WeatherSnapshot | 'loading' | 'error'>>({});

    useEffect(() => {
        const id = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(id);
    }, []);

    useEffect(() => {
        if (!zones.length) return;
        if (!zones.some((z) => z.id === activeId)) setActiveId(zones[0].id);
    }, [zones, activeId]);

    const active = useMemo(() => zones.find((z) => z.id === activeId) ?? zones[0], [zones, activeId]);

    useEffect(() => {
        if (!active?.id) return;
        const lat = active.latitude;
        const lon = active.longitude;
        if (lat == null || lon == null) {
            setWeatherById((prev) => ({ ...prev, [active.id]: 'error' }));
            return;
        }
        const cached = weatherById[active.id];
        if (cached && cached !== 'loading' && cached !== 'error') return;

        let cancelled = false;
        setWeatherById((prev) => ({ ...prev, [active.id]: 'loading' }));

        fetchOpenMeteo(lat, lon)
            .then((snap) => {
                if (cancelled) return;
                setWeatherById((prev) => ({ ...prev, [active.id]: snap ?? 'error' }));
            })
            .catch(() => {
                if (cancelled) return;
                setWeatherById((prev) => ({ ...prev, [active.id]: 'error' }));
            });

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- cache por zona
    }, [active?.id, active?.latitude, active?.longitude]);

    if (!zones.length || !active) return null;

    const time = formatClockInZone(now, active.timeZone);
    const dateLine = formatDateInZone(now, active.timeZone);
    const weatherState = weatherById[active.id];
    const weather =
        weatherState && weatherState !== 'loading' && weatherState !== 'error' ? weatherState : null;

    return (
        <div className="trip-feed__zone-hub" aria-label="Fuso e clima por destino">
            <div className="trip-feed__zone-flags" role="tablist" aria-label="Destinos do roteiro">
                {zones.map((z) => {
                    const selected = z.id === active.id;
                    return (
                        <button
                            key={z.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls="trip-feed-zone-modules"
                            title={z.label}
                            className={`trip-feed__zone-flag${selected ? ' is-active' : ''}${z.id === 'home' ? ' trip-feed__zone-flag--home' : ''}`}
                            onClick={() => setActiveId(z.id)}
                        >
                            <span className="trip-feed__zone-flag-emoji" aria-hidden>
                                {z.flag}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="trip-feed__zone-stack" id="trip-feed-zone-modules" role="tabpanel">
                <div className="trip-feed__zone-module trip-feed__zone-module--clock">
                    <span className="trip-feed__zone-module-kicker">Horário</span>
                    <span className="trip-feed__zone-clock-city">{active.label}</span>
                    <time className="trip-feed__zone-clock-time" dateTime={time}>
                        {time}
                    </time>
                    <span className="trip-feed__zone-clock-date">{dateLine}</span>
                </div>
                <div className="trip-feed__zone-module trip-feed__zone-module--weather" aria-live="polite">
                    <span className="trip-feed__zone-module-kicker">Clima agora</span>
                    {weatherState === 'loading' ? (
                        <span className="trip-feed__zone-weather-line">Carregando…</span>
                    ) : weather ? (
                        <>
                            <span className="trip-feed__zone-weather-temp">
                                {Math.round(weather.temperature)}°
                            </span>
                            <span className="trip-feed__zone-weather-summary">{weather.summary}</span>
                            {weather.humidity != null ? (
                                <span className="trip-feed__zone-weather-meta">Umidade {weather.humidity}%</span>
                            ) : null}
                        </>
                    ) : (
                        <span className="trip-feed__zone-weather-line trip-feed__zone-weather-line--muted">
                            Sem previsão
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}