import React, { useEffect, useRef, useState } from "react";

import Game from "../../jewel/Game";

const styles = {
    container: {
        position: "fixed",
        top: 10,
        right: 10,
        zIndex: 10,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 6,
        color: "#fff",
        fontSize: 12,
    },
    toggle: {
        padding: "6px 12px",
        color: "#fff",
        fontSize: 12,
        background: "rgba(0, 0, 0, 0.55)",
        border: "1px solid rgba(255, 255, 255, 0.5)",
        borderRadius: 4,
        cursor: "pointer",
    },
    panel: {
        display: "flex",
        gap: 6,
        padding: 8,
        background: "rgba(0, 0, 0, 0.6)",
        borderRadius: 6,
    },
    card: (active) => ({
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        padding: "6px 8px",
        color: "#fff",
        fontSize: 12,
        background: active ? "rgba(76, 201, 240, 0.25)" : "rgba(255, 255, 255, 0.06)",
        border: active ? "1px solid #4cc9f0" : "1px solid rgba(255, 255, 255, 0.2)",
        borderRadius: 4,
        cursor: active ? "default" : "pointer",
    }),
};

/** 직업 스프라이트시트의 정면 서 있기 프레임을 그대로 그려서 보여줌 */
const JobPreview = ({ texture }) => {
    const ref = useRef(null);

    useEffect(() => {
        const canvas = ref.current;
        const source = texture?.baseTexture?.resource?.source;
        if (!canvas || !source) return;
        const { x, y, width, height } = texture.frame;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
    }, [texture]);

    return <canvas ref={ref} style={{ width: 48, height: 64, imageRendering: "pixelated" }} />;
};

export default function JobPanel() {
    const [jobs, setJobs] = useState(() => (Game.ready ? Game.getJobs() : []));
    const [current, setCurrent] = useState(() => Game.hero?.jobKey ?? null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onReady = () => {
            setJobs(Game.getJobs());
            setCurrent(Game.hero.jobKey);
        };
        const onJobChange = (e) => setCurrent(e.detail);
        window.addEventListener("jewel:ready", onReady);
        window.addEventListener("jewel:jobChange", onJobChange);
        return () => {
            window.removeEventListener("jewel:ready", onReady);
            window.removeEventListener("jewel:jobChange", onJobChange);
        };
    }, []);

    if (jobs.length < 2) return null;

    // 클릭 후 버튼에 포커스가 남아 있으면 Enter/Space 로 다시 눌릴 수 있어서 포커스를 뺌
    const blur = (e) => e.currentTarget.blur();

    return (
        <div style={styles.container}>
            <button
                id="job-toggle"
                style={styles.toggle}
                onClick={(e) => { blur(e); setOpen(v => !v); }}
            >
                직업 변경
            </button>
            {open && (
                <div style={styles.panel}>
                    {jobs.map(job => (
                        <button
                            key={job.key}
                            data-job={job.key}
                            style={styles.card(job.key === current)}
                            onClick={(e) => { blur(e); Game.changeJob(job.key); }}
                        >
                            <JobPreview texture={job.preview} />
                            <span>{job.name}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
