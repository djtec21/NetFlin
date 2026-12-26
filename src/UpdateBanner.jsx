import { useEffect, useState } from 'react';

export default function UpdateBanner() {
  const [update, setUpdate] = useState({});
  useEffect(() => {
    window.api.getUpdate().then(setUpdate);
    return window.api.onUpdate(setUpdate);
  }, []);
  if (update.status !== 'ready' && update.status !== 'manual') return null;
  return (
    <div className="update" role="status">
      Version {update.version} disponible
      <button className="primary" onClick={() => window.api.applyUpdate()}>
        {update.status === 'ready' ? 'Redémarrer' : 'Télécharger'}
      </button>
    </div>
  );
}
