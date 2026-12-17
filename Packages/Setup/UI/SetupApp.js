// Languages
import en from '../I18n/en.js';

// Shared Components
import { formatText, createElement } from '../../Shared/Utils/DomUtils.js';
import {
  attachCustomScrollbar,
  createApiKeyInput,
  createButton,
  createCheckbox,
  createDropDown,
  createInputBox,
  createLogoLoader,
  createModal,
  createProviderScroller,
  createTagSelector,
} from '../../Shared/Bubbly/Index.js';
import { createProviderIcon } from '../../Shared/Icons/Icons.js';
import {
  calculateLastCompletedStep,
  findInitialScene,
  hydrateSetupState,
  serializeSetupState,
  setupStepIds,
  validateStep,
} from './SetupStore.js';

const dictionaries = { en };

function getDictionary(locale) {
  return dictionaries[locale] ?? en;
}

function captureFocusState(container) {
  const activeElement = document.activeElement;

  if (!activeElement || !container.contains(activeElement) || !activeElement.__focusKey) {
    return null;
  }

  return {
    focusKey: activeElement.__focusKey,
    selectionStart:
      typeof activeElement.selectionStart === 'number' ? activeElement.selectionStart : null,
    selectionEnd:
      typeof activeElement.selectionEnd === 'number' ? activeElement.selectionEnd : null,
  };
}

function restoreFocusState(container, focusState) {
  if (!focusState) {
    return;
  }

  const nextElement = Array.from(container.querySelectorAll('input, button')).find(
    (element) => element.__focusKey === focusState.focusKey,
  );

  if (!nextElement) {
    return;
  }

  nextElement.focus();

  if (
    typeof nextElement.setSelectionRange === 'function' &&
    focusState.selectionStart !== null &&
    focusState.selectionEnd !== null
  ) {
    nextElement.setSelectionRange(focusState.selectionStart, focusState.selectionEnd);
  }
}

function createProviderIdentity(provider, strings) {
  const identity = createElement('div', 'setup-provider-detail-card__identity');
  const iconWrap = createElement('span', 'setup-provider-detail-card__icon');
  const iconImage = createProviderIcon(provider.iconPath, {
    className: 'setup-provider-detail-card__icon-image',
    alt: `${provider.label} icon`,
  });
  iconWrap.append(iconImage);

  const textWrap = createElement('div', 'setup-provider-detail-card__copy');
  const titleRow = createElement('div', 'setup-provider-detail-card__title-row');
  titleRow.append(
    createElement('h3', 'setup-provider-detail-card__title', provider.label),
    createElement(
      'span',
      'setup-provider-detail-card__badge',
      provider.type === 'local' ? strings.common.localBadge : strings.common.cloudBadge,
    ),
  );
  textWrap.append(titleRow);
  identity.append(iconWrap, textWrap);
  return identity;
}

async function bootstrap() {
  const payload = await window.JoaniumSetup.bootstrap();
  const strings = getDictionary(payload.state.locale);
  const providersById = new Map(payload.providers.map((provider) => [provider.id, provider]));

  let state = hydrateSetupState({
    persistedState: payload.state,
    providers: payload.providers,
  });
  let scene = findInitialScene(state, providersById);
  let showValidation = false;
  let runtimeError = '';
  let autoSaveTimer = 0;
  let providerScroller = null;
  let currentDobDropDown = null;
  let currentScrollbar = null;
  let isImporting = false;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.getElementById('app');
  const modal = createModal({ closeLabel: strings.common.close });
  document.body.append(modal.element);

  // ── Splash screen ──────────────────────────────────────────────────────────
  function showSplash() {
    const { element, done } = createLogoLoader({ logoPath: payload.logoPath, duration: 5000 });
    root.replaceChildren(element);
    return done;
  }

  // ── Step transition ────────────────────────────────────────────────────────
  function transitionScene(next) {
    return new Promise((resolve) => {
      const wrapper = root.querySelector('.setup-stage-wrapper');
      if (!wrapper || reducedMotion.matches) {
        next();
        resolve();
        return;
      }
      wrapper.classList.add('is-leaving');
      setTimeout(() => {
        next();
        resolve();
      }, 230);
    });
  }

  function persistDraft() {
    window.clearTimeout(autoSaveTimer);

    autoSaveTimer = window.setTimeout(async () => {
      try {
        const serialized = serializeSetupState(state, providersById);
        await window.JoaniumSetup.saveDraft(serialized);
      } catch {
        runtimeError = strings.paths.localDataFile;
        render();
      }
    }, 220);
  }

  function patchState(mutator, { rerender = true } = {}) {
    const nextState = structuredClone(state);
    mutator(nextState);
    nextState.lastCompletedStep = calculateLastCompletedStep(nextState, providersById);
    state = nextState;
    runtimeError = '';
    persistDraft();

    if (rerender) {
      render();
    }
  }

  async function goNext() {
    if (!validateStep(scene, state, providersById)) {
      showValidation = true;
      render();
      return;
    }

    showValidation = false;
    const stepIndex = setupStepIds.indexOf(scene);

    if (stepIndex < setupStepIds.length - 1) {
      scene = setupStepIds[stepIndex + 1];
      await transitionScene(() => render());
    }
  }

  async function completeOnboarding() {
    if (!validateStep('usage', state, providersById)) {
      scene = 'usage';
      showValidation = true;
      await transitionScene(() => render());
      return;
    }

    // Cancel any pending draft auto-save. If it were allowed to fire after
    // setup:complete it would overwrite onboardingCompleted back to false.
    window.clearTimeout(autoSaveTimer);
    autoSaveTimer = 0;

    try {
      const completedState = {
        ...serializeSetupState(state, providersById),
        onboardingCompleted: true,
      };
      await window.JoaniumSetup.complete(completedState);
      await window.JoaniumSetup.openPackage('Shell');
    } catch {
      runtimeError = strings.paths.localDataFile;
      render();
    }
  }

  async function handleImportFile() {
    isImporting = true;
    runtimeError = '';
    render();

    try {
      const result = await window.JoaniumSetup.importBackup();

      if (result.canceled) {
        isImporting = false;
        render();
        return;
      }

      if (!result.ok) {
        isImporting = false;
        runtimeError = strings.origin.importFailed;
        render();
        return;
      }

      window.clearTimeout(autoSaveTimer);
      autoSaveTimer = 0;

      await window.JoaniumSetup.openPackage('Shell');
    } catch {
      isImporting = false;
      runtimeError = strings.origin.importFailed;
      render();
    }
  }

  function getStageMessage() {
    if (runtimeError) {
      return `Could not update ${runtimeError}.`;
    }

    if (showValidation && scene !== 'welcome') {
      return strings.flow.validation[scene] ?? '';
    }

    return '';
  }

  function renderConsentScene() {
    const stage = createElement('section', 'setup-stage');
    stage.append(
      createElement('span', 'setup-stage__eyebrow', strings.consent.eyebrow),
      createElement('h1', 'setup-stage__title', strings.consent.title),
      createElement('p', 'setup-stage__description', strings.consent.description),
    );

    const { element: checkboxEl } = createCheckbox({
      label: strings.consent.checkboxLabel,
      description: strings.consent.checkboxDescription,
      checked: state.consentAccepted,
      onChange: (nextChecked) => {
        patchState(
          (draft) => {
            draft.consentAccepted = nextChecked;
          },
          { rerender: false },
        );
        const actionButton = root.querySelector('.setup-stage__actions .joanium-button');
        if (actionButton) actionButton.disabled = !nextChecked;
      },
    });

    const links = createElement('div', 'setup-inline-links');
    const { element: termsBtn } = createButton({
      label: strings.consent.termsLink,
      variant: 'ghost',
      size: 'compact',
      onClick: () => {
        const { element: loader } = createLogoLoader({
          logoPath: payload.logoPath,
          infinite: true,
          inline: true,
        });

        const iframe = document.createElement('iframe');
        iframe.src = 'https://www.joanium.com/terms';
        iframe.style.width = '100%';
        iframe.style.height = '600px';
        iframe.style.border = 'none';
        iframe.style.opacity = '0';
        iframe.style.transition = 'opacity 0.3s ease';

        iframe.onload = () => {
          loader.remove();
          iframe.style.opacity = '1';
        };

        modal.open({
          title: strings.documents.terms.title,
          nodes: [loader, iframe],
        });
      },
    });
    links.append(
      createElement('span', 'setup-inline-links__prefix', strings.consent.reviewPrefix),
      termsBtn,
    );

    stage.append(checkboxEl, links);
    return stage;
  }

  function renderOriginScene() {
    const stage = createElement('section', 'setup-stage');
    stage.append(
      createElement('h1', 'setup-stage__title', strings.origin.title),
      createElement('p', 'setup-stage__description', strings.origin.description),
    );

    const grid = createElement('div', 'setup-origin-grid');

    const freshCard = createElement(
      'article',
      `setup-origin-card${isImporting ? ' setup-origin-card--disabled' : ''}`,
    );
    const freshIcon = createElement('span', 'setup-origin-card__icon');
    freshIcon.textContent = '\u2728';
    const freshContent = createElement('div', 'setup-origin-card__content');
    freshContent.append(
      createElement('h3', 'setup-origin-card__title', strings.origin.freshLabel),
      createElement('p', 'setup-origin-card__description', strings.origin.freshDescription),
    );
    freshCard.append(freshIcon, freshContent);
    freshCard.addEventListener('click', () => {
      if (isImporting) return;
      goNext();
    });

    const importCard = createElement(
      'article',
      `setup-origin-card${isImporting ? ' setup-origin-card--disabled' : ''}`,
    );
    const importIcon = createElement('span', 'setup-origin-card__icon');
    importIcon.textContent = '\uD83D\uDCC1';
    const importContent = createElement('div', 'setup-origin-card__content');
    importContent.append(
      createElement('h3', 'setup-origin-card__title', strings.origin.importLabel),
      createElement('p', 'setup-origin-card__description', strings.origin.importDescription),
    );

    if (isImporting) {
      const importingLabel = createElement(
        'p',
        'setup-origin-card__importing',
        strings.origin.importing,
      );
      importContent.append(importingLabel);
    }

    importCard.append(importIcon, importContent);
    importCard.addEventListener('click', () => {
      if (isImporting) return;
      handleImportFile();
    });

    grid.append(freshCard, importCard);
    stage.append(grid);
    return stage;
  }

  function renderNameScene() {
    const stage = createElement('section', 'setup-stage');
    stage.append(
      createElement('h1', 'setup-stage__title', strings.name.title),
      createElement('p', 'setup-stage__description', strings.name.description),
    );

    const nameInput = createInputBox({
      label: strings.name.inputLabel,
      value: state.profile.name,
      placeholder: strings.name.inputPlaceholder,
      description: strings.name.helper,
      focusKey: 'profile.name',
      autoFocus: true,
      onInput: (value) => {
        patchState(
          (draft) => {
            draft.profile.name = value;
          },
          { rerender: false },
        );
      },
      onKeyDown: (event) => {
        if (event.key === 'Enter') {
          goNext();
        }
      },
    });

    stage.append(nameInput.element);
    return stage;
  }

  function renderDobScene() {
    const stage = createElement('section', 'setup-stage');
    stage.append(
      createElement('h1', 'setup-stage__title', strings.dob.title),
      createElement('p', 'setup-stage__description', strings.dob.description),
    );

    const grid = createElement('div', 'setup-date-grid');
    const dayInput = createInputBox({
      label: strings.dob.dayLabel,
      value: state.profile.dateOfBirth.day,
      placeholder: strings.dob.dayPlaceholder,
      focusKey: 'profile.dob.day',
      inputMode: 'numeric',
      maxLength: 2,
      allow: 'numeric',
      onInput: (value) => {
        patchState(
          (draft) => {
            draft.profile.dateOfBirth.day = value.replace(/\D/g, '').slice(0, 2);
          },
          { rerender: false },
        );
      },
    });
    const yearInput = createInputBox({
      label: strings.dob.yearLabel,
      value: state.profile.dateOfBirth.year,
      placeholder: strings.dob.yearPlaceholder,
      description: strings.dob.helper,
      focusKey: 'profile.dob.year',
      inputMode: 'numeric',
      maxLength: 4,
      allow: 'numeric',
      onInput: (value) => {
        patchState(
          (draft) => {
            draft.profile.dateOfBirth.year = value.replace(/\D/g, '').slice(0, 4);
          },
          { rerender: false },
        );
      },
    });

    currentDobDropDown = createDropDown({
      label: strings.dob.monthLabel,
      options: strings.dob.months.filter((m) => m.value),
      selectedValue: state.profile.dateOfBirth.month,
      placeholder: strings.dob.months[0].label,
      focusKey: 'profile.dob.month',
      onChange: (value) => {
        patchState(
          (draft) => {
            draft.profile.dateOfBirth.month = value;
          },
          { rerender: false },
        );
      },
    });

    grid.append(dayInput.element, currentDobDropDown.element, yearInput.element);
    stage.append(grid);
    return stage;
  }

  function renderProviderConfig(provider) {
    const providerDetails = state.providers.details[provider.id];
    const card = createElement('section', 'setup-provider-detail-card');
    card.append(createProviderIdentity(provider, strings));

    const setupSection = createElement('section', 'setup-provider-config__section');

    for (const requirement of provider.requirements) {
      const labelTemplate =
        requirement.kind === 'secret'
          ? strings.providers.apiKeyLabel
          : strings.providers.localEndpointLabel;
      const placeholderTemplate =
        requirement.kind === 'secret'
          ? strings.providers.apiKeyPlaceholder
          : strings.providers.localEndpointPlaceholder;

      if (requirement.kind === 'secret') {
        const secretInput = createApiKeyInput({
          label: formatText(labelTemplate, { provider: provider.label }),
          value: providerDetails.apiKey ?? '',
          placeholder: placeholderTemplate,
          description: strings.providers.helper,
          focusKey: `providers.${provider.id}.apiKey`,
          revealLabel: strings.common.show,
          hideLabel: strings.common.hide,
          onInput: (value) => {
            patchState(
              (draft) => {
                draft.providers.details[provider.id].apiKey = value;
              },
              { rerender: false },
            );
          },
        });
        setupSection.append(secretInput.element);
      } else {
        const endpointInput = createInputBox({
          label: formatText(labelTemplate, { provider: provider.label }),
          value: providerDetails.endpoint ?? provider.endpoint,
          placeholder: placeholderTemplate,
          description: strings.providers.localEndpointHelper,
          focusKey: `providers.${provider.id}.endpoint`,
          type: 'url',
          inputMode: 'url',
          onInput: (value) => {
            patchState(
              (draft) => {
                draft.providers.details[provider.id].endpoint = value;
              },
              { rerender: false },
            );
          },
        });
        setupSection.append(endpointInput.element);
      }
    }

    card.append(setupSection);
    return card;
  }

  function syncProviderDetailSection(stage) {
    const DETAIL_SLOT = 'setup-provider-detail-slot';

    const existing = stage.querySelector(`.${DETAIL_SLOT}`);
    if (existing) {
      existing.remove();
    }

    if (state.providers.selected.length === 0) {
      return;
    }

    const slot = createElement('div', DETAIL_SLOT);

    slot.append(
      createElement(
        'span',
        'setup-provider-config__label setup-provider-config__label--selected',
        strings.providers.selectedProvidersLabel,
      ),
    );

    const detailGrid = createElement('div', 'setup-provider-detail-grid');

    for (const providerId of state.providers.selected) {
      const provider = providersById.get(providerId);

      if (provider) {
        detailGrid.append(renderProviderConfig(provider));
      }
    }

    slot.append(detailGrid);

    // Insert right before the security card so layout order is preserved
    const securityCard = stage.querySelector('.setup-security-card');
    stage.insertBefore(slot, securityCard);
  }

  function renderProvidersScene() {
    const stage = createElement('section', 'setup-stage setup-stage--providers');
    stage.append(
      createElement('h1', 'setup-stage__title', strings.providers.title),
      createElement('p', 'setup-stage__description', strings.providers.description),
    );

    providerScroller?.dispose?.();
    providerScroller = createProviderScroller({
      providers: payload.providers,
      selectedProviderIds: state.providers.selected,
      onToggle: (_providerId, selectedProviderIds) => {
        patchState(
          (draft) => {
            draft.providers.selected = selectedProviderIds;
          },
          { rerender: false },
        );
        syncProviderDetailSection(stage);
      },
    });
    stage.append(providerScroller.element);

    const securityCard = createElement('div', 'setup-security-card');
    securityCard.append(
      createElement('span', 'setup-security-card__title', strings.providers.securityTitle),
      createElement('p', 'setup-security-card__body', strings.providers.securityBody),
    );
    stage.append(securityCard);

    syncProviderDetailSection(stage);

    return stage;
  }

  function renderUsageScene() {
    const stage = createElement('section', 'setup-stage');
    stage.append(
      createElement('h1', 'setup-stage__title', strings.usage.title),
      createElement('p', 'setup-stage__description', strings.usage.description),
    );

    const { element: selectorEl } = createTagSelector({
      options: strings.usage.options,
      selectedValues: state.usageModes,
      onToggle: (optionId, nextIsSelected) => {
        patchState(
          (draft) => {
            if (nextIsSelected) {
              draft.usageModes = [...new Set([...draft.usageModes, optionId])];
            } else {
              draft.usageModes = draft.usageModes.filter((item) => item !== optionId);
            }
          },
          { rerender: false },
        );
      },
    });

    stage.append(selectorEl);
    return stage;
  }

  function renderWelcomeScene() {
    const stage = createElement('section', 'setup-stage setup-stage--welcome');

    const badge = createElement('span', 'setup-success-badge');
    badge.textContent = '✦  Setup complete';
    stage.append(badge);

    stage.append(
      createElement(
        'h1',
        'setup-stage__title',
        formatText(strings.welcome.title, {
          name: state.profile.name || strings.appName,
          appName: strings.appName,
        }),
      ),
      createElement(
        'p',
        'setup-stage__description',
        formatText(strings.welcome.description, {
          appName: strings.appName,
        }),
      ),
    );

    const featureGrid = createElement('div', 'setup-feature-grid');
    strings.welcome.features.forEach((feature, index) => {
      const card = createElement('article', 'setup-feature-card');
      card.style.setProperty('--card-index', String(index));
      const iconWrap = createElement('span', 'setup-feature-card__icon-wrap');
      iconWrap.append(createElement('span', 'setup-feature-card__icon', feature.icon));
      const content = createElement('div', 'setup-feature-card__content');
      content.append(
        createElement('strong', 'setup-feature-card__title', feature.title),
        createElement('p', 'setup-feature-card__body', feature.body),
      );
      card.append(iconWrap, content);
      featureGrid.append(card);
    });
    stage.append(featureGrid);

    return stage;
  }

  function renderStage() {
    if (scene === 'consent') {
      return renderConsentScene();
    }

    if (scene === 'origin') {
      return renderOriginScene();
    }

    if (scene === 'name') {
      return renderNameScene();
    }

    if (scene === 'dob') {
      return renderDobScene();
    }

    if (scene === 'providers') {
      return renderProvidersScene();
    }

    if (scene === 'usage') {
      return renderUsageScene();
    }

    return renderWelcomeScene();
  }

  function appendActionArea(stage) {
    const message = getStageMessage();

    if (message) {
      stage.append(createElement('div', 'setup-stage__message', message));
    }

    const isOriginStep = scene === 'origin';

    if (isOriginStep) {
      return;
    }

    const actions = createElement('div', 'setup-stage__actions');
    const isFinalStep = scene === 'welcome';
    const { element: actionBtn } = createButton({
      label:
        scene === 'consent'
          ? strings.common.start
          : isFinalStep
            ? strings.common.letGo
            : strings.common.next,
      variant: 'primary',
      disabled: scene === 'consent' ? !state.consentAccepted : false,
      onClick: isFinalStep ? completeOnboarding : goNext,
    });
    actions.append(actionBtn);
    stage.append(actions);
  }

  function render() {
    const focusState = captureFocusState(root);
    const shell = createElement('main', 'setup-shell');
    const body = createElement('section', 'setup-shell__body');

    // Dispose portalled components before renderStage creates new ones
    currentDobDropDown?.dispose();
    currentDobDropDown = null;

    const stage = renderStage();

    appendActionArea(stage);

    const stageWrapper = createElement('div', 'setup-stage-wrapper');
    stageWrapper.append(stage);
    body.append(stageWrapper);
    shell.append(body);

    // Dispose previous scrollbar before wiping the DOM
    currentScrollbar?.dispose();
    currentScrollbar = null;

    root.replaceChildren(shell);
    restoreFocusState(root, focusState);

    // Attach AFTER elements are in the DOM so the first measurement is accurate
    currentScrollbar = attachCustomScrollbar(stageWrapper, stage, {
      top: 34,
      bottom: 34,
      right: 12,
    });
  }

  if (!reducedMotion.matches) await showSplash();
  render();
}

bootstrap();
