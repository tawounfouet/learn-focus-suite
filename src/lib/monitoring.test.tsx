import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  init: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock("@/lib/runtime", () => ({ isLiveApi: true, API_MODE: "http" }));
vi.mock("@/data/http/client", () => ({ client: { GET: mocks.get } }));
vi.mock("@sentry/react", () => ({ init: mocks.init, captureException: mocks.captureException }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("supervision du navigateur", () => {
  it("ne charge pas Sentry sans DSN fourni par l'API", async () => {
    mocks.get.mockResolvedValue({ data: { sentryDsn: null, environment: "staging", release: null } });
    const { initMonitoring, reportError } = await import("./monitoring");
    await initMonitoring();
    reportError(new Error("ignorée"));
    expect(mocks.init).not.toHaveBeenCalled();
    expect(mocks.captureException).not.toHaveBeenCalled();
  });

  it("initialise Sentry, envoie les erreurs survenues avant, nettoie les événements", async () => {
    mocks.get.mockResolvedValue({
      data: {
        sentryDsn: "https://cle@o1.ingest.de.sentry.io/2",
        environment: "production",
        release: "abc123",
      },
    });
    const { initMonitoring, reportError } = await import("./monitoring");
    const early = new Error("avant le chargement");
    reportError(early);
    await initMonitoring();

    expect(mocks.init).toHaveBeenCalledTimes(1);
    const options = mocks.init.mock.calls[0][0];
    expect(options).toMatchObject({ environment: "production", release: "abc123", tracesSampleRate: 0 });
    expect(mocks.captureException).toHaveBeenCalledWith(early);

    const event = options.beforeSend({
      user: { email: "marie@example.com" },
      request: {
        url: "https://learnhub.example/reset-password?token=secret#x",
        cookies: { lh_session: "secret" },
        query_string: "token=secret",
      },
    });
    expect(JSON.stringify(event)).not.toContain("secret");
    expect(event.user).toBeUndefined();
    expect(event.request.url).toBe("https://learnhub.example/reset-password");

    reportError(new Error("après"));
    expect(mocks.captureException).toHaveBeenCalledTimes(2);
  });

  it("une erreur de l'API de configuration ne gêne pas l'application", async () => {
    mocks.get.mockRejectedValue(new Error("réseau"));
    const { initMonitoring } = await import("./monitoring");
    await expect(initMonitoring()).resolves.toBeUndefined();
  });
});

describe("page d'erreur des routes", () => {
  it("affiche un message en français et signale l'erreur", async () => {
    mocks.get.mockResolvedValue({
      data: { sentryDsn: "https://cle@o1.ingest.de.sentry.io/2", environment: "x", release: null },
    });
    const { initMonitoring } = await import("./monitoring");
    await initMonitoring();
    const { RouteError } = await import("@/app/RouteError");
    const Broken = () => {
      throw new Error("rendu impossible");
    };
    const router = createMemoryRouter([{ path: "/", element: <Broken />, errorElement: <RouteError /> }]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole("heading", { name: "Une erreur inattendue est survenue" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recharger la page" })).toBeInTheDocument();
    expect(mocks.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "rendu impossible" }),
    );
  });

  it("après une mise en production, propose de recharger sans signaler d'erreur", async () => {
    const { RouteError } = await import("@/app/RouteError");
    const Stale = () => {
      throw new TypeError("Failed to fetch dynamically imported module: /assets/Catalog-abc.js");
    };
    const router = createMemoryRouter([{ path: "/", element: <Stale />, errorElement: <RouteError /> }]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole("heading", { name: "Une nouvelle version est disponible" }),
    ).toBeInTheDocument();
    expect(mocks.captureException).not.toHaveBeenCalled();
  });
});
