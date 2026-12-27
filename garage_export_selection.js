import { minecraftVersions } from './minecraft_pack_export.js';

// Take a snapshot of the garage when opening the picker. Return the selected
// configurations in storage order so the exporter's newest-wins rule is intact.
export function selectGarageVehicles(configurations, isSupported = () => true) {
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'trin-dialog garage-export-dialog';
        dialog.setAttribute('aria-labelledby', 'garage-export-title');

        const title = document.createElement('h2');
        title.id = 'garage-export-title';
        title.textContent = 'Export to Trin Pack';

        const versionLabel = document.createElement('label');
        versionLabel.className = 'garage-export-version';
        const versionText = document.createElement('span');
        versionText.textContent = 'Minecraft version';
        const version = document.createElement('select');
        version.id = 'garage-export-version';
        for (const target of minecraftVersions) {
            const option = document.createElement('option');
            option.value = target;
            option.textContent = target + ' (Forge)';
            version.append(option);
        }
        version.value = minecraftVersions[0];
        versionLabel.append(versionText, version);

        const toolbar = document.createElement('div');
        toolbar.className = 'garage-export-selection-toolbar';
        const selectAllLabel = document.createElement('label');
        const selectAll = document.createElement('input');
        selectAll.type = 'checkbox';
        selectAllLabel.append(selectAll, ' Select all');
        const count = document.createElement('span');
        count.setAttribute('aria-live', 'polite');
        toolbar.append(selectAllLabel, count);

        const list = document.createElement('div');
        list.className = 'garage-export-checklist';
        const choices = configurations.map(configuration => {
            const row = document.createElement('label');
            row.className = 'garage-export-choice';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = true;
            const text = document.createElement('span');
            text.className = 'garage-export-choice-text';
            const name = document.createElement('strong');
            name.textContent = configuration.name || configuration.model || 'Unnamed vehicle';
            text.append(name);
            if (configuration.model && configuration.model !== name.textContent) {
                const model = document.createElement('small');
                model.textContent = configuration.model;
                text.append(model);
            }
            if (!isSupported(configuration)) {
                const note = document.createElement('small');
                note.textContent = 'Not supported for Minecraft export';
                note.className = 'garage-export-unsupported';
                text.append(note);
            }
            row.append(checkbox, text);
            return {configuration, checkbox, row};
        });
        // Match the newest-first order of the garage cards.
        for (const {row} of [...choices].reverse()) list.append(row);
        if (!choices.length) {
            const empty = document.createElement('p');
            empty.textContent = 'Your garage is empty.';
            list.append(empty);
        }

        const actions = document.createElement('div');
        actions.className = 'trin-dialog-actions garage-export-dialog-actions';
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'sub-button';
        cancel.textContent = 'Cancel';
        const confirm = document.createElement('button');
        confirm.type = 'button';
        confirm.className = 'main-button garage-export-confirm';
        actions.append(cancel, confirm);

        function updateSelection() {
            const selectedCount = choices.filter(choice => choice.checkbox.checked).length;
            selectAll.checked = choices.length > 0 && selectedCount === choices.length;
            selectAll.indeterminate = selectedCount > 0 && selectedCount < choices.length;
            selectAll.disabled = !choices.length;
            count.textContent = selectedCount + ' / ' + choices.length + ' selected';
            confirm.textContent = selectedCount === 1 ? 'Export 1 vehicle' : 'Export ' + selectedCount + ' vehicles';
            confirm.disabled = selectedCount === 0;
        }

        selectAll.addEventListener('change', () => {
            choices.forEach(choice => { choice.checkbox.checked = selectAll.checked; });
            updateSelection();
        });
        list.addEventListener('change', updateSelection);
        cancel.addEventListener('click', () => dialog.close());
        let selected = null;
        confirm.addEventListener('click', () => {
            if (confirm.disabled) return;
            selected = {version: version.value, configurations: choices.filter(choice => choice.checkbox.checked).map(choice => choice.configuration)};
            dialog.close();
        });
        // Esc and Cancel both resolve null; no download or saved-data changes.
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(selected);
        }, {once: true});

        const note = document.createElement('p');
        note.className = 'garage-export-replacement-note';
        note.textContent = 'This replaces your previous garage pack. Keep vehicles already in use selected.';
        dialog.append(title, versionLabel, toolbar, list, actions, note);
        document.body.append(dialog);
        updateSelection();
        dialog.showModal();
    });
}
