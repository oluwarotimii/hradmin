import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { getAllStaff } from '../services/staffManagementService';

interface DepartmentData {
  name: string;
  value: number;
}

interface DepartmentChartProps {
  data?: DepartmentData[];
}

const COLORS = ['#1e40af', '#0f9f92', '#7c3aed', '#e58a13', '#dc4c72', '#2563eb', '#64748b'];

function createAnnularSlice(start: number, end: number, outerRadius: number, innerRadius: number) {
  const shape = new THREE.Shape();
  const steps = Math.max(8, Math.ceil((end - start) * 28));
  for (let i = 0; i <= steps; i += 1) {
    const angle = start + ((end - start) * i) / steps;
    const x = outerRadius * Math.cos(angle);
    const y = outerRadius * Math.sin(angle);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const angle = start + ((end - start) * i) / steps;
    shape.lineTo(innerRadius * Math.cos(angle), innerRadius * Math.sin(angle));
  }
  shape.closePath();
  return shape;
}

export function DepartmentChart({ data: providedData }: DepartmentChartProps) {
  const [fetchedData, setFetchedData] = useState<DepartmentData[]>([]);
  const [loading, setLoading] = useState(!providedData);
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [tooltip, setTooltip] = useState<{ name: string; count: number; percent: number; x: number; y: number } | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const chartData = providedData ?? fetchedData;

  useEffect(() => {
    if (providedData) {
      setLoading(false);
      return;
    }
    let active = true;
    getAllStaff(1, 1000, { status: 'active' })
      .then((response) => {
        if (!active || !response.success || !response.staff) return;
        const counts = new Map<string, number>();
        response.staff.forEach((staff: any) => {
          const department = staff.department?.trim() || 'Unassigned';
          counts.set(department, (counts.get(department) || 0) + 1);
        });
        setFetchedData(Array.from(counts, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value));
      })
      .catch((error) => console.error('Could not load active department counts:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [providedData]);

  const chartSlices = useMemo(() => {
    const sorted = chartData.filter((item) => item.value > 0).slice().sort((a, b) => b.value - a.value);
    if (sorted.length <= 6) return sorted;
    const top = sorted.slice(0, 5);
    const remainder = sorted.slice(5).reduce((sum, item) => sum + item.value, 0);
    return [...top, { name: 'Other departments', value: remainder }];
  }, [chartData]);
  const activeHeadcount = chartData.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0);
  const chartTotal = chartSlices.reduce((sum, item) => sum + item.value, 0);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || loading || chartTotal <= 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglAvailable(false);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, -4.8, 7.3);
    camera.lookAt(0, 0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xffffff, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.replaceChildren(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(-3, -4, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xc6d8ff, 0.9);
    fillLight.position.set(4, 3, 5);
    scene.add(fillLight);

    const slices: THREE.Mesh[] = [];
    let angle = -Math.PI / 2;
    chartSlices.forEach((slice, index) => {
      const sweep = (slice.value / chartTotal) * Math.PI * 2;
      const gap = chartSlices.length > 1 ? Math.min(0.025, sweep * 0.12) : 0;
      const geometry = new THREE.ExtrudeGeometry(createAnnularSlice(angle + gap, angle + sweep - gap, 1.42, 0.82), {
        depth: 0.23,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        curveSegments: 3,
      });
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        color: COLORS[index % COLORS.length],
        roughness: 0.43,
        metalness: 0.02,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { index, ...slice, percent: (slice.value / chartTotal) * 100 };
      scene.add(mesh);
      slices.push(mesh);
      angle += sweep;
    });

    const resize = () => {
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovered: THREE.Mesh | null = null;
    const onPointerMove = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(slices, false)[0]?.object as THREE.Mesh | undefined;
      if (hovered && hovered !== hit) hovered.scale.setScalar(1);
      hovered = hit || null;
      if (hovered) {
        hovered.scale.setScalar(1.045);
        const item = hovered.userData;
        setTooltip({ name: item.name, count: item.value, percent: item.percent, x: event.clientX - rect.left, y: event.clientY - rect.top });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setTooltip(null);
        renderer.domElement.style.cursor = 'default';
      }
      renderer.render(scene, camera);
    };
    const onPointerLeave = () => {
      if (hovered) hovered.scale.setScalar(1);
      hovered = null;
      setTooltip(null);
      renderer.render(scene, camera);
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    return () => {
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [chartSlices, chartTotal, loading]);

  return (
    <div className="card department-chart-card">
      <style>{`
        .department-chart-card { padding: 1.25rem; min-width: 0; }
        .department-chart-layout { display: grid; grid-template-columns: minmax(210px, 1fr) minmax(150px, .9fr); align-items: center; gap: 1rem; }
        .department-chart-stage { position: relative; height: 270px; min-width: 0; }
        .department-chart-legend { display: flex; flex-direction: column; gap: .65rem; max-height: 270px; overflow: auto; padding-right: .25rem; }
        .department-chart-tooltip { position: absolute; z-index: 2; pointer-events: none; transform: translate(10px, 10px); }
        @media (max-width: 700px) {
          .department-chart-layout { grid-template-columns: 1fr; }
          .department-chart-stage { height: 230px; }
          .department-chart-legend { max-height: none; }
        }
      `}</style>
      <div style={{ marginBottom: '0.75rem' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>Active staff by department</h3>
        <p style={{ margin: '0.25rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>Current active headcount</p>
      </div>
      {loading ? (
        <div style={{ height: 220, display: 'grid', placeItems: 'center', color: '#64748b', fontSize: '0.875rem' }}>Loading departments…</div>
      ) : chartTotal === 0 ? (
        <div style={{ height: 220, display: 'grid', placeItems: 'center', color: '#64748b', fontSize: '0.875rem' }}>No active staff data available.</div>
      ) : (
        <div className="department-chart-layout">
          <div className="department-chart-stage">
            {webglAvailable ? (
              <>
                <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
                <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center', pointerEvents: 'none', transform: 'translateY(9px)' }}>
                  <span style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Active staff</span>
                  <strong style={{ color: '#0f172a', fontSize: '1.7rem', lineHeight: 1.1 }}>{activeHeadcount}</strong>
                </div>
                {tooltip && <div className="department-chart-tooltip" style={{ left: tooltip.x, top: tooltip.y, background: '#0f172a', color: 'white', borderRadius: 8, padding: '0.4rem 0.55rem', boxShadow: '0 5px 18px rgba(15,23,42,.22)', fontSize: '0.72rem' }}><strong>{tooltip.name}</strong><div>{tooltip.count} staff · {tooltip.percent.toFixed(1)}%</div></div>}
              </>
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <div aria-label={`${activeHeadcount} active staff across ${chartSlices.length} departments`} style={{ width: 190, height: 190, borderRadius: '50%', background: `conic-gradient(${chartSlices.map((slice, i) => `${COLORS[i % COLORS.length]} ${chartSlices.slice(0, i).reduce((sum, prev) => sum + prev.value, 0) / chartTotal * 100}% ${(chartSlices.slice(0, i + 1).reduce((sum, prev) => sum + prev.value, 0) / chartTotal) * 100}%`).join(', ')})`, display: 'grid', placeItems: 'center' }}>
                  <div style={{ width: 112, height: 112, borderRadius: '50%', background: 'white', display: 'grid', placeContent: 'center', textAlign: 'center' }}><span style={{ fontSize: '0.65rem', color: '#64748b' }}>ACTIVE STAFF</span><strong style={{ fontSize: '1.5rem', color: '#0f172a' }}>{activeHeadcount}</strong></div>
                </div>
              </div>
            )}
          </div>
          <div className="department-chart-legend" aria-label="Department breakdown">
            {chartSlices.map((slice, index) => (
              <div key={slice.name} style={{ display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr) auto', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: COLORS[index % COLORS.length] }} />
                <span title={slice.name} style={{ color: '#475569', fontSize: '0.78rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{slice.name}</span>
                <span style={{ color: '#0f172a', fontSize: '0.76rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{slice.value} <span style={{ color: '#94a3b8', fontWeight: 500 }}>{Math.round((slice.value / chartTotal) * 100)}%</span></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
