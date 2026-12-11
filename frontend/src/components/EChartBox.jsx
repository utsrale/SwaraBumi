import React, { useEffect, useRef } from "react";
import * as echarts from "echarts";

export default function EChartBox({ option, height = 240, ariaLabel }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const instance = echarts.init(containerRef.current);
    chartRef.current = instance;

    const handleResize = () => {
      if (chartRef.current) chartRef.current.resize();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chartRef.current && option) {
      chartRef.current.setOption(option, true);
    }
  }, [option]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      style={{ height: `${height}px` }}
      className="w-full"
    />
  );
}
