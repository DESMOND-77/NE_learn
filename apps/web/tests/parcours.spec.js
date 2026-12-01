import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';

test('parcours étudiant : leçon, quiz, TP et outils', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/connexion?mode=register');
  await page.getByPlaceholder('Ex. Awa N.').fill('Étudiant Test');
  await page.getByPlaceholder('toi@exemple.fr').fill(`e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.org`);
  await page.getByPlaceholder('10 caractères minimum').fill('UnMotDePasseSolide123!');
  await page.getByRole('button', { name: 'Créer mon espace étudiant' }).click();
  await expect(page).toHaveURL(/\/espace/);

  await page.goto('/cours/modele-osi');
  await page.getByRole('button', { name: 'J’ai terminé' }).click();
  await expect(page.locator('.lesson-heading')).toContainText('LEÇON 2');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Marquer à revoir' })).toBeVisible();

  const quiz = await (await page.request.get('/api/quizzes/quiz-osi')).json();
  await page.goto('/quiz/quiz-osi');
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    await expect(page.locator('.question-panel h2')).toHaveText(q.prompt);
    if (q.type === 'order') {
      await expect(page.locator('.order-answers strong').first()).not.toBeEmpty();
      await page.locator('.order-answers button:not([disabled])').first().click();
    } else if (q.type === 'match') {
      const selects = page.locator('.match-answers select');
      await selects.first().selectOption({index:1});
      await expect(page.getByRole('button', {name:'Soumettre mes réponses'})).toBeDisabled();
      for (let n = 1; n < await selects.count(); n++) await selects.nth(n).selectOption({index:n+1});
    } else if (q.type === 'numeric') {
      await page.getByPlaceholder('Saisis un nombre').fill('443');
    } else if (q.type === 'multiple') {
      await page.locator('.question-panel input[type=checkbox]').first().check();
    } else {
      await page.locator('.question-panel input[type=radio]').first().check();
    }
    if (i < quiz.questions.length - 1) await page.getByRole('button', { name: 'Suivante' }).click();
  }
  await page.getByRole('button', { name: 'Terminer le quiz' }).click();
  await expect(page.getByText('Résultat enregistré dans ton espace étudiant.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Correction détaillée' })).toBeVisible();
  await expect(page.locator('.question-review')).toHaveCount(quiz.questions.length);
  await expect(page.locator('.question-review').first()).toContainText('Raisonnement :');
  await expect(page.locator('.question-review').first()).toContainText('Erreur à éviter :');

  await page.goto('/laboratoires/lab-premier-lan');
  const checks = page.locator('input[type=checkbox]');
  await expect(checks).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const saved = page.waitForResponse(response => response.url().includes('/checklist') && response.request().method() === 'PUT');
    await checks.nth(i).check();
    await saved;
  }
  await page.locator('input[name=lab-answer]').first().check();
  await page.getByRole('button', { name: 'Valider mon travail' }).click();
  await expect(page.getByText(/TP validé|laboratoire validé|félicitations/i).first()).toBeVisible();
  await page.goto('/espace');
  await expect(page.locator('body')).toContainText('Étudiant');

  await page.goto('/assistant');
  await page.getByRole('button', { name: 'Calcule 192.168.1.70/26' }).click();
  await expect(page.locator('.chat-messages')).toContainText('192.168.1.64/26');
  await page.goto('/outils?outil=ip');
  await expect(page.locator('.primary-result')).toContainText('192.168.1.64/26');
  await page.getByRole('tab', { name: 'Mode exercice' }).click();
  for (const [label, value] of [['Adresse réseau','192.168.1.64'], ['Adresse de broadcast','192.168.1.127'], ['Premier hôte','192.168.1.65'], ['Dernier hôte','192.168.1.126'], ['Hôtes utilisables','62']]) await page.getByLabel(label, { exact:true }).fill(value);
  await page.getByRole('button', { name: 'Vérifier mes réponses' }).click();
  await expect(page.getByText('Tout est correct !', { exact:false })).toBeVisible();
  await page.getByRole('button', { name: 'Activer le mode clair' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect.poll(async () => (await (await page.request.get('/api/auth/me')).json()).user).toBeNull();
  expect(errors).toEqual([]);
});

test('mise en page mobile et accès libre aux cours avancés', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/cours/signaux-telecoms');
  await expect(page.locator('h1').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('ressources avancées et budgets de liaison', async ({ page }) => {
  const errors=[];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/cours/bilans-transmission');
  await expect(page.getByRole('heading',{name:'Bilans de liaison optique et radio'})).toBeVisible();
  await page.goto('/outils?outil=telecom');
  const budget=page.locator('.tool-panel').filter({has:page.getByRole('heading',{name:'Bilans de liaison optique et radio'})});
  await expect(budget.getByText('-7,00 dBm', {exact:true})).toBeVisible();
  await expect(budget).toContainText('Marge de sensibilité = 11,00 dB');
  await budget.getByLabel('Longueur de fibre (km)').fill('80');
  await expect(budget).toContainText('Hors de la plage saisie.');
  await budget.getByLabel('Longueur de fibre (km)').fill('');
  await expect(budget).toContainText('valeur numérique requise');
  await budget.getByRole('button',{name:'Radio espace libre'}).click();
  await expect(budget).toContainText('100,05 dB');
  await expect(budget).toContainText('17,95 dB');
  await page.goto('/laboratoires/lab-openflow');
  await expect(page.getByRole('heading',{name:'Équipements et outils'})).toBeVisible();
  await expect(page.getByText('procedure-openflow.txt')).toBeVisible();
  await page.goto('/laboratoires/lab-premier-lan');
  await expect(page.getByText('PC-A — 192.168.1.10/24')).toBeVisible();
  await page.goto('/quiz');
  await page.getByLabel("Niveau de l'examen").selectOption('3');
  await page.getByLabel('Nombre de questions').selectOption('5');
  await expect(page.getByLabel('Nombre de questions')).toHaveValue('5');
  await page.getByRole('button',{name:'Commencer'}).click();
  await expect(page).toHaveURL(/\/examen\//);
  await expect(page.getByText('QUESTION 1 / 5')).toBeVisible();
  expect(errors).toEqual([]);
});

test('bilan optique utilisable sur mobile', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/outils?outil=telecom');
  const budget=page.locator('.tool-panel').filter({has:page.getByRole('heading',{name:'Bilans de liaison optique et radio'})});
  await expect(budget.getByLabel('Longueur de fibre (km)')).toBeVisible();
  await budget.getByLabel('Longueur de fibre (km)').fill('40');
  await expect(budget).toContainText('12,00 dB');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('visualisations et outils d’ingénierie avancés', async ({page})=>{
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/outils?outil=telecom');
  const visual=page.locator('.tool-panel').filter({has:page.getByRole('heading',{name:'AM, FM, QAM et OFDM : modèles interactifs'})});
  await expect(visual.getByRole('img',{name:'Signal AM idéalisé'})).toBeVisible();
  await visual.getByLabel('Type analogique').selectOption('FM');
  await expect(visual.getByRole('img',{name:'Signal FM idéalisé'})).toBeVisible();
  await visual.getByLabel('Ordre de modulation').selectOption('4');
  await expect(visual.getByRole('img',{name:'Constellation 4-QAM'})).toBeVisible();
  await expect(visual).toContainText('2 bits par symbole');
  await page.goto('/outils?outil=ingenierie');
  const capacity=page.locator('.tool-panel').filter({has:page.getByRole('heading',{name:'Dimensionnement et disponibilité'})});
  await expect(capacity).toContainText('87,5 Mbit/s');
  await capacity.getByLabel('Trafic moyen (Mbit/s)').fill('90');
  await expect(capacity).toContainText('112,5 Mbit/s');
  await capacity.getByRole('button',{name:'Disponibilité'}).click();
  await expect(capacity).toContainText('99,9 %');
  await expect(capacity).toContainText('8,76 h');
  const mpls=page.locator('.tool-panel').filter({has:page.getByRole('heading',{name:'Manipuler une pile MPLS'})});
  await mpls.getByRole('button',{name:'Ajouter (push)'}).click();
  await mpls.getByLabel('Label entier (16 à 1 048 575)').fill('200');
  await mpls.getByRole('button',{name:'Ajouter (push)'}).click();
  await expect(mpls).toContainText('200 → 100');
  await mpls.getByLabel('Label entier (16 à 1 048 575)').fill('300');
  await mpls.getByRole('button',{name:'Remplacer (swap)'}).click();
  await expect(mpls).toContainText('300 → 100');
  await mpls.getByRole('button',{name:'Retirer (pop)'}).click();
  await expect(mpls).toContainText('Fond de pile (S = 1) : 100');
  await page.goto('/laboratoires/lab-vpn-wireguard');
  await expect(page.getByRole('heading',{name:'TP avancé — Tester un VPN WireGuard isolé'})).toBeVisible();
  await expect(page.getByText('procedure-wireguard.txt')).toBeVisible();
  expect(errors).toEqual([]);
});

test('outils d’ingénierie sur mobile',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/outils?outil=ingenierie');
  await expect(page.getByRole('heading',{name:'Manipuler une pile MPLS'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('administration, groupe enseignant et parcours étudiant', async ({ browser, page }) => {
  const email=`admin-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.org`, pass='MotDePasseE2E!2026';
  async function signup(p, name, address) {
    await p.goto('/connexion?mode=register');await p.getByPlaceholder('Ex. Awa N.').fill(name);
    await p.getByPlaceholder('toi@exemple.fr').fill(address);await p.getByPlaceholder('10 caractères minimum').fill(pass);
    await p.getByRole('button',{name:'Créer mon espace étudiant'}).click();await expect(p).toHaveURL(/\/espace/);
  }
  await signup(page,'Admin E2E',email);
  const promoted=spawnSync(process.execPath,['--env-file-if-exists=.env','scripts/promote-admin.mjs',email],{encoding:'utf8',env:process.env});
  expect(promoted.status, promoted.stderr).toBe(0);
  await page.reload();await page.goto('/administration');
  await expect(page.getByRole('heading',{name:'Gestion des rôles'})).toBeVisible();
  const teacherContext=await browser.newContext(), teacher=await teacherContext.newPage();
  const teacherMail=`prof-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.org`;
  const studentContext=await browser.newContext(), student=await studentContext.newPage();
  try {
    await signup(teacher,'Enseignant E2E',teacherMail);
    await signup(student,'Étudiant E2E',`etudiant-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.org`);
    await page.getByLabel('Rechercher un compte').fill(teacherMail);await page.getByRole('button',{name:'Rechercher',exact:true}).click();
    await page.getByLabel('Rôle de Enseignant E2E').selectOption('teacher');
    page.once('dialog', dialog=>dialog.accept());await page.getByRole('button',{name:'Enregistrer',exact:true}).click();
    await expect(page.getByText('Rôle mis à jour.')).toBeVisible();
    await teacher.reload();await teacher.goto('/groupes');
    await teacher.getByLabel('Nom du groupe').fill('Groupe E2E');await teacher.getByRole('button',{name:'Créer le groupe'}).click();
    const invitation=(await teacher.locator('.notice code').innerText()).trim();expect(invitation).toHaveLength(43);
    await teacher.getByRole('link',{name:/Groupe E2E/}).click();
    await teacher.getByLabel('Ressource à affecter').selectOption('modele-osi');
    await teacher.getByRole('button',{name:'Affecter',exact:true}).click();
    await expect(teacher.getByRole('link',{name:/Modèle OSI/})).toBeVisible();
    await teacher.getByLabel('Type de ressource').selectOption('quiz');
    await teacher.getByLabel('Ressource à affecter').selectOption('quiz-osi');
    await teacher.getByRole('button',{name:'Affecter',exact:true}).click();
    await expect(teacher.getByRole('link',{name:/Quiz.*OSI/i})).toBeVisible();
    await student.goto('/groupes');await student.getByLabel('Code d’invitation').fill(invitation);await student.getByRole('button',{name:'Rejoindre',exact:true}).click();
    await student.getByRole('link',{name:/Groupe E2E/}).click();
    await expect(student.getByText('Cours · À faire')).toBeVisible();
    const course=await (await student.request.get('/api/courses/modele-osi')).json();
    for(const lesson of course.lessons){const r=await student.request.put(`/api/progress/lessons/modele-osi/${lesson.id}`,{data:{complete:true}});expect(r.status()).toBe(200);}
    await student.reload();await expect(student.getByText('Cours · Terminé')).toBeVisible();
    await teacher.reload();await expect(teacher.getByRole('row',{name:/Étudiant E2E/})).toContainText('1 / 2');
    await student.goto('/compte');await student.getByLabel('Nom affiché').fill('Étudiant modifié');await student.getByRole('button',{name:'Enregistrer le profil'}).click();
    await expect(student.getByText('Profil mis à jour.')).toBeVisible();
    const download=student.waitForEvent('download');await student.getByRole('button',{name:'Télécharger mes données'}).click();
    expect((await download).suggestedFilename()).toBe('mes-donnees-ne-learn.json');
    await student.getByLabel('Mot de passe actuel',{exact:true}).fill(pass);
    await student.getByLabel('Nouveau mot de passe',{exact:true}).fill('NouveauMotDePasse!2026');
    await student.getByLabel('Confirmer le nouveau mot de passe').fill('NouveauMotDePasse!2026');
    await student.getByRole('button',{name:'Modifier le mot de passe'}).click();await expect(student).toHaveURL(/\/connexion/);
  } finally {await teacherContext.close();await studentContext.close();}
});
