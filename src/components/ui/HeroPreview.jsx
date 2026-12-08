import React, { useEffect, useRef } from "react";

/** PIXI 텍스처 한 장을 캔버스에 그대로 그림 (직업 미리보기, NPC 얼굴 등) */
export default function TexturePreview({ texture, scale = 1, style }) {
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
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
    }, [texture]);

    const w = texture?.frame?.width ?? 0, h = texture?.frame?.height ?? 0;
    return <canvas ref={ref} style={{ width: w * scale, height: h * scale, imageRendering: "pixelated", ...style }} />;
}
