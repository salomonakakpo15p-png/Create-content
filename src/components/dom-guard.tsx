"use client";

import { useEffect } from "react";

/**
 * Corrige l'erreur React "Failed to execute 'removeChild' on 'Node'" qui
 * survient quand le DOM réel a été modifié en dehors de React (route
 * announcer de Next.js, portails Radix, extensions de traduction...).
 *
 * React tente alors de retirer un nœud dont le parent a changé, ce qui
 * lève une NotFoundError et casse l'application entière.
 *
 * Le patch vérifie que le nœud est réellement un enfant du parent avant
 * d'appeler removeChild, et ignore sinon l'appel. insertBefore n'est PAS
 * patché : toute insertion sautée laisserait des nœuds fantômes dans le
 * DOM et dupliquerait l'affichage (ancien + nouveau contenus visibles).
 */
export function DomGuard() {
  useEffect(() => {
    const originalRemoveChild = Node.prototype.removeChild;

    // eslint-disable-next-line @typescript-eslint/no-this-alias
    Node.prototype.removeChild = function (this: Node, child: Node): Node {
      if (child.parentNode !== this) {
        return child;
      }
      return originalRemoveChild.call(this, child);
    } as typeof Node.prototype.removeChild;

    return () => {
      Node.prototype.removeChild = originalRemoveChild;
    };
  }, []);

  return null;
}
