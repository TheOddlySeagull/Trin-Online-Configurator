const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Minimal DOM harness for selection behavior, following the existing Node tests.
class Element {
    constructor(tag) {
        this.tagName = tag;
        this.children = [];
        this.listeners = new Map();
        this.attributes = {};
        this.checked = false;
        this.disabled = false;
        this.textContent = '';
    }
    append(...children) {
        for (const child of children) {
            if (typeof child !== 'string') child.parent = this;
            this.children.push(child);
        }
    }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(type, cb) { this.listeners.set(type, cb); }
    dispatch(type) {
        this.listeners.get(type)?.({target:this});
        if (type === 'change') this.parent?.dispatch(type);
    }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatch('close'); }
    remove() {
        this.parent.children = this.parent.children.filter(child => child !== this);
        this.parent = null;
    }
}

(async () => {
    const source = fs.readFileSync(path.join(__dirname, '../garage_export_selection.js'), 'utf8');
    const cardSource = fs.readFileSync(path.join(__dirname, '../configuration_saved.js'), 'utf8');
    assert.ok(!cardSource.includes('Export Minecraft JAR (1.12.2)'));
    assert.match(cardSource, /downloadGarageMinecraftPack\(selected,/);
    const {selectGarageVehicles} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    global.document = {createElement: tag => new Element(tag), body: new Element('body')};
    const configs = [
        {id:'a', name:'First car', model:'Urlon Sedan', supported:true},
        {id:'b', name:'Second car', model:'Ropy Nova', supported:true},
        {id:'c', name:'Old model', model:'Unmapped', supported:false},
    ];
    function open(entries = configs) {
        const result = selectGarageVehicles(entries, item => item.supported);
        const dialog = document.body.children.at(-1);
        assert.ok(dialog.open);
        assert.ok(dialog.className.split(' ').includes('trin-dialog'));
        const [title, toolbar, list, actions] = dialog.children;
        assert.equal(title.textContent, 'Export to Trin Pack');
        const [allLabel, count] = toolbar.children;
        const [selectAll] = allLabel.children;
        const [cancel, confirm] = actions.children;
        assert.ok(actions.className.split(' ').includes('trin-dialog-actions'));
        assert.equal(cancel.className, 'sub-button');
        assert.ok(confirm.className.split(' ').includes('main-button'));
        const rows = list.children.filter(row => row.tagName === 'label');
        return {result, dialog, list, rows, selectAll, count, cancel, confirm};
    }

    let picker = open();
    assert.equal(picker.rows.length,3);
    assert.ok(picker.rows.every(row => row.children[0].checked));
    assert.equal(picker.count.textContent,'3 / 3 selected');
    assert.equal(picker.rows[0].children[1].children[0].textContent,'Old model');
    assert.equal(picker.rows[0].children[1].children.at(-1).textContent,'Not supported for Minecraft export');
    const second = picker.rows[1].children[0];
    second.checked = false;
    second.dispatch('change');
    assert.equal(picker.count.textContent,'2 / 3 selected');
    assert.ok(picker.selectAll.indeterminate);
    picker.confirm.dispatch('click');
    assert.deepEqual((await picker.result).map(c => c.id), ['a','c']);
    assert.equal(document.body.children.length,0);

    picker = open();
    assert.ok(picker.rows.every(row => row.children[0].checked));
    picker.selectAll.checked = false;
    picker.selectAll.dispatch('change');
    assert.ok(picker.confirm.disabled);
    assert.equal(picker.count.textContent,'0 / 3 selected');
    picker.selectAll.checked = true;
    picker.selectAll.dispatch('change');
    assert.ok(picker.rows.every(row => row.children[0].checked));
    picker.cancel.dispatch('click');
    assert.equal(await picker.result,null);

    picker = open();
    picker.dialog.close(); // Native dialog close (including Escape).
    assert.equal(await picker.result,null);
    picker = open([]);
    assert.ok(picker.confirm.disabled);
    assert.ok(picker.selectAll.disabled);
    assert.equal(picker.list.children[0].textContent,'Your garage is empty.');
    picker.cancel.dispatch('click');
    assert.equal(await picker.result,null);

    picker = open(Array.from({length:80}, (_,i) => ({id:i,name:'Car '+i,supported:true})));
    assert.equal(picker.rows.length,80);
    assert.equal(picker.count.textContent,'80 / 80 selected');
    picker.cancel.dispatch('click');
    assert.equal(await picker.result,null);
    console.log('PASS: garage checklist selection, cancellation, empty and large garages, newest-first display, original order export and no per-vehicle JAR button');
})().catch(error => { console.error(error); process.exitCode = 1; });
