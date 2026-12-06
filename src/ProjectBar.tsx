// The top of every screen inside a project: its drawing and name on the left, and a discreet "Cambiar" on the right.
import { useState } from 'react';
import type { Proj } from './model';
import { iconChoices, projectIcon } from './projectIcons';
import { Choice, IcoPeople } from './ui';

export function ProjectBar({ project, projects, open, onToggle }: { project: Proj; projects: Proj[]; open: boolean; onToggle: () => void }) {
  return (
    <div className="where">
      <span className="where-ico" aria-hidden="true">{projectIcon(project, projects).glyph}</span>
      <span className="where-name">{project.name || 'Mi proyecto'}</span>
      <span className="sr-only">Cóbrate bonito</span>
      <button type="button" className="where-switch" aria-expanded={open} onClick={onToggle}>
        {open ? 'Cerrar ▴' : 'Cambiar ▾'}
      </button>
    </div>
  );
}

/** What opens under the bar. At most four options: two other projects, all of them, and this one's drawing. */
export function ProjectMenu({ project, projects, onPick, onAll, onIcon }: {
  project: Proj;
  projects: Proj[];
  onPick: (id: string) => void;
  /** The list of every project, which is also where a new one is made. */
  onAll: () => void;
  onIcon: (iconId: string) => void;
}) {
  const [drawing, setDrawing] = useState(false);
  const [page, setPage] = useState(0);
  const mine = projectIcon(project, projects);
  const emoji = (glyph: string) => <span className="ico-emoji" aria-hidden="true">{glyph}</span>;

  if (drawing) {
    return (
      <section className="stack">
        <h1>Dibujo del proyecto</h1>
        <div className="emblems">
          {iconChoices(mine.id, page).map((i) => (
            <button key={i.id} type="button" className="emblem-btn" onClick={() => onIcon(i.id)}>
              <span className="emblem-glyph" aria-hidden="true">{i.glyph}</span>
              <span>{i.name}</span>
            </button>
          ))}
        </div>
        <Choice label="Ver otros" onClick={() => setPage(page + 1)} />
      </section>
    );
  }
  return (
    <section className="stack">
      <h1>Cambiar de proyecto</h1>
      {projects.filter((x) => x.id !== project.id).slice(0, 2).map((x) => (
        <Choice key={x.id} icon={emoji(projectIcon(x, projects).glyph)} label={x.name || 'Sin nombre'} onClick={() => onPick(x.id)} />
      ))}
      <Choice icon={<IcoPeople />} label="Todos o nuevo" onClick={onAll} />
      <Choice icon={emoji(mine.glyph)} label="Cambiar el dibujo" onClick={() => setDrawing(true)} />
    </section>
  );
}
