import { Suspense } from 'react';

import { act, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { UserProvider } from '@frontend/context/UserContext';

import { RollSessionProvider, useRollSession } from './RollSession';

const user = { id: 'u1' } as never;

/**
 * The page when the tab's HTML has arrived and React is about to put it in its place: the
 * fallback, marked as queued (`$~`). The providers around it have no HTML of their own.
 */
const QUEUED_TAB = '<!--$~--><template id="B:0"></template><p>loading</p><!--/$-->';

function Tab() {
  const { mode, setMode } = useRollSession();
  return <button onClick={() => setMode('advantage')}>{mode}</button>;
}

/**
 * Between the provider and the Suspense there is always some component, as Next's router is on the
 * sheet. It matters: right under the provider, React doesn't pass the change on to the Suspense.
 */
function Page() {
  return (
    <Suspense fallback={<p>loading</p>}>
      <Tab />
    </Suspense>
  );
}

function Sheet() {
  return (
    <UserProvider user={user}>
      <RollSessionProvider rollerId="c1" rollerName="Lyra">
        <Page />
      </RollSessionProvider>
    </UserProvider>
  );
}

describe('RollSessionProvider', () => {
  // A new context value above a tab in that state makes React drop the server's HTML and draw
  // the tab again: for a moment the page has it twice (RULES_REFERENCE.md, section 11)
  it('hidrata sem descartar a aba que o servidor mandou e ainda não apareceu', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    container.innerHTML = QUEUED_TAB;

    const root = await act(async () => hydrateRoot(container, <Sheet />));
    const afterHydration = container.innerHTML;
    await act(async () => root.unmount());
    container.remove();

    // Still waiting for the server's HTML to be put in place, not drawn again by the browser
    expect(afterHydration).toBe(QUEUED_TAB);
  });

  it('quem lê a sessão acompanha as mudanças', () => {
    render(<Sheet />);
    expect(screen.getByRole('button')).toHaveTextContent('normal');
    act(() => screen.getByRole('button').click());
    expect(screen.getByRole('button')).toHaveTextContent('advantage');
  });
});
