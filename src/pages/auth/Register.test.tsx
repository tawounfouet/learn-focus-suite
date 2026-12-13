import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import Register from "./Register";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  signedIn: vi.fn(),
  listeners: {} as Record<string, (event: { detail: { response: string } }) => void>,
  reset: vi.fn(),
}));

vi.mock("@/data/http/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/data/http/client")>()),
  client: { GET: mocks.get, POST: mocks.post },
  unwrap: (promise: Promise<unknown>) => promise,
}));
vi.mock("@/session/LiveSession", () => ({ useLiveAuth: () => ({ signedIn: mocks.signedIn }) }));
// SDK factice : le vrai charge des cadres depuis *.frcapi.com.
vi.mock("@friendlycaptcha/sdk", () => ({
  FriendlyCaptchaSDK: class {
    createWidget() {
      return {
        addEventListener: (name: string, fn: (event: { detail: { response: string } }) => void) => {
          mocks.listeners[name] = fn;
        },
        reset: mocks.reset,
        destroy: vi.fn(),
      };
    }
  },
}));

function renderRegister() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Register />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Prénom"), "Ada");
  await user.type(screen.getByLabelText("Nom"), "Lovelace");
  await user.type(screen.getByLabelText("Adresse e-mail"), "ada@example.com");
  await user.type(screen.getByLabelText("Mot de passe"), "une phrase assez longue");
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listeners = {};
  mocks.post.mockResolvedValue({ id: "u-1" });
});

describe("Inscription et contrôle anti-robot", () => {
  it("attend le jeton du widget puis l'envoie avec l'inscription", async () => {
    mocks.get.mockResolvedValue({ sitekey: "cle-de-site", endpoint: "eu" });
    renderRegister();
    expect(await screen.findByTestId("captcha-widget")).toBeInTheDocument();
    const user = await fillForm();

    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText(/contrôle anti-robot n'est pas encore terminé/)).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();

    await waitFor(() => expect(mocks.listeners["frc:widget.complete"]).toBeDefined());
    mocks.listeners["frc:widget.complete"]({ detail: { response: "jeton-frc" } });
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post.mock.calls[0][1].body).toMatchObject({ captchaToken: "jeton-frc" });
  });

  it("relance le contrôle après un refus de l'API (jeton à usage unique)", async () => {
    mocks.get.mockResolvedValue({ sitekey: "cle-de-site", endpoint: "global" });
    mocks.post.mockRejectedValue(new Error("Adresse déjà utilisée."));
    renderRegister();
    await screen.findByTestId("captcha-widget");
    const user = await fillForm();
    await waitFor(() => expect(mocks.listeners["frc:widget.complete"]).toBeDefined());
    mocks.listeners["frc:widget.complete"]({ detail: { response: "jeton-frc" } });

    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await waitFor(() => expect(mocks.reset).toHaveBeenCalledTimes(1));
  });

  it("sans clé de site (développement), pas de widget ni de jeton", async () => {
    mocks.get.mockResolvedValue({ sitekey: null, endpoint: "global" });
    renderRegister();
    const user = await fillForm();
    await waitFor(() => expect(screen.getByRole("button", { name: "Créer mon compte" })).toBeEnabled());
    expect(screen.queryByTestId("captcha-widget")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post.mock.calls[0][1].body).toMatchObject({ captchaToken: null });
  });
});
