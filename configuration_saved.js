import { isExportVehicle, downloadGarageMinecraftPack } from "./minecraft_pack_export_ui.js";
import { selectGarageVehicles } from "./garage_export_selection.js";
import { loadCustomWraps } from "./custom_wraps.js";
import { delete_saved_configuration, calculatePrice, save_new_configuration, get_saved_configurations } from "./comunicator.js";
import { get_vehicle_model, get_vehicle_id, partMapping, get_texture, get_interior_texture_type } from "./data.js";
import { addTextureToModel } from "./three_model_viewer.js";
import { createRenderPanel } from "./configurator_renderer.js";
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';


// Function to reead all the configurations from the localStorage
function read_configurations() {
    // Retrieving the list of saved configurations from localStorage
    let saved_configurations = get_saved_configurations();

    //Get the saved-configurations-container div
    const saved_configurations_container = document.getElementById('saved-configurations-container');

    // Add json file input
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.json';
    importInput.id = 'jsonFileInput';
    importInput.addEventListener('change', handleFileInputChange);

    // Add an "Import Configuration" button
    const importButton = document.createElement('button');
    importButton.classList.add('saved-configuration-card-button');
    importButton.innerHTML = "Import Configuration from Json";
    // Disable button
    //importButton.disabled = true;
    // Trigger import when the import button is clicked
    importButton.addEventListener('click', () => {
        importInput.click();
    });

    const toolbar = document.createElement('div');
    toolbar.className = 'garage-toolbar';
    toolbar.appendChild(importButton);
    const garageButton = document.createElement('button');
    garageButton.classList.add('saved-configuration-card-button');
    garageButton.textContent = 'Export to Trin Pack';
    garageButton.title = 'Choose vehicles and Minecraft version for your JAR';
    const exportStatus = document.createElement('div');
    exportStatus.className = 'garage-export-status';
    exportStatus.setAttribute('role', 'status');
    exportStatus.setAttribute('aria-live', 'polite');
    let lastDownloadURL;
    garageButton.addEventListener('click', async () => {
        garageButton.disabled = true;
        try {
            const selected = await selectGarageVehicles(get_saved_configurations(), isExportVehicle);
            if (!selected) return;
            const {version, configurations} = selected;
            if (lastDownloadURL) URL.revokeObjectURL(lastDownloadURL);
            lastDownloadURL = null;
            // Mobile browsers may block downloads started after asynchronous generation.
            const autoDownload = !matchMedia('(pointer: coarse)').matches;
            exportStatus.textContent = 'Preparing Minecraft ' + version + ' garage export…';
            const result = await downloadGarageMinecraftPack(configurations, version, (current, total, name) => {
                exportStatus.textContent = 'Generating ' + current + '/' + total + ': ' + name;
            }, autoDownload);
            exportStatus.textContent = result.exported
                ? 'Prepared ' + result.exported + ' of ' + result.total + ' vehicles (Minecraft ' + version + ').'
                : 'No supported vehicles could be exported.';
            if (result.pack) {
                lastDownloadURL = URL.createObjectURL(result.pack.blob);
                const link = document.createElement('a');
                link.className = 'garage-download-link';
                link.href = lastDownloadURL;
                link.download = result.pack.filename;
                link.textContent = autoDownload ? 'Download again' : 'Download Minecraft JAR';
                exportStatus.append(document.createElement('br'), link);
            }
            if (result.skipped.length) {
                const details = document.createElement('details');
                const summary = document.createElement('summary');
                summary.textContent = result.skipped.length + ' skipped vehicle(s)';
                const list = document.createElement('ul');
                for (const {name, reason} of result.skipped) {
                    const line = document.createElement('li');
                    line.textContent = name + ': ' + reason;
                    list.appendChild(line);
                }
                details.append(summary, list);
                exportStatus.appendChild(details);
            }
        } catch (error) {
            console.error('Garage export failed:', error);
            exportStatus.textContent = 'Garage export failed: ' + error.message;
        } finally {
            garageButton.disabled = false;
        }
    });
    toolbar.append(garageButton, exportStatus);
    saved_configurations_container.appendChild(toolbar);

    // Copy the list and reverse it
    let saved_configurations_copy = saved_configurations.slice();
    saved_configurations_copy.reverse();

    // For each saved configuration, call create_saved_configuration_card with the configuration and index
    for (let i = 0; i < saved_configurations_copy.length; i++) {
        saved_configurations_container.appendChild(create_saved_configuration_card(saved_configurations_copy[i]));
    }
}

// Function to export a configuration as a .json file
function downloadConfigurationAsJSON(configuration) {
    // Convert the configuration object to a JSON string
    const jsonConfig = JSON.stringify(configuration, null, 2); // The third argument adds indentation for readability

    // Create a Blob from the JSON data
    const blob = new Blob([jsonConfig], { type: 'application/json' });

    // Create a temporary anchor element for download
    const downloadLink = document.createElement('a');
    downloadLink.href = URL.createObjectURL(blob);
    const name = String(configuration.name || configuration.model || 'configuration')
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .trim().replace(/[. ]+$/g, '').slice(0, 120);
    downloadLink.download = `${name || 'configuration'}.json`;

    // Programmatically trigger a click event on the anchor element
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
}

// Function to import configuration from JSON file
async function importConfigurationFromJSON(file) {
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const importedConfig = JSON.parse(event.target.result);
            const savedConfig = save_new_configuration(importedConfig); // Call your existing function to save the new configuration
            console.log('Configuration imported successfully:', importedConfig);

            //Get the saved-configurations-container div and add the new configuration card after the button (so as second child)
            const saved_configurations_container = document.getElementById('saved-configurations-container');
            saved_configurations_container.insertBefore(create_saved_configuration_card(savedConfig), saved_configurations_container.children[1]);

        } catch (error) {
            console.error('Error importing configuration:', error);
        }
    };
    reader.readAsText(file);
}

// Function to handle file input change event
function handleFileInputChange(event) {
    const file = event.target.files[0];
    if (file) {
        importConfigurationFromJSON(file);
    }
}

// Function to handle download
function downloadImage(imageUrl) {
    // Create a temporary anchor element
    const downloadLink = document.createElement('a');
    downloadLink.href = imageUrl;
    downloadLink.download = 'configuration_skin.png'; // Set the desired file name

    // Attach an error event handler
    downloadLink.addEventListener('error', () => {
        // Display an error message on the page
        const errorMessage = document.createElement('p');
        errorMessage.textContent = 'Download failed. Please try again later.';
        document.body.appendChild(errorMessage);
    });

    // Programmatically trigger a click event on the anchor element
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
}

// Function to create a card for each saved configuration
export function create_saved_configuration_card(configuration) {
    // Create a new div element for the configuration card
    const cardDiv = document.createElement('div');
    cardDiv.classList.add('saved-configuration-card-main');

    //##########################################################################################################

    // Add the top line
    const topLine = document.createElement('div');
    topLine.classList.add('saved-configuration-card-title');

    // Add title to top line
    const title = document.createElement('h3');
    title.textContent = configuration.name || configuration.model;
    const modelName = document.createElement("p");
    modelName.textContent = configuration.model;


    //----------------------------------------------------------------------------------------------------------

    topLine.appendChild(title);
    topLine.appendChild(modelName);

    //##########################################################################################################

    // Add the central line
    const centralLine = document.createElement('div');
    centralLine.classList.add('saved-configuration-card-central');

    //----------------------------------------------------------------------------------------------------------

    // Add the details
    const details = document.createElement('div');
    details.classList.add('saved-configuration-card-details');

    //-----------------------------------------------------

    // Base Price:
    const basePrice = document.createElement('h4');
    basePrice.innerHTML = "Base Price: " + configuration.base_price + " grons";

    //Paints:
    const paintTitle = document.createElement('h4');
    paintTitle.innerHTML = "Paints:";


    //Paint list:
    const paintList = document.createElement('ul');
    // If polychrome, add 1000 grons to the base price
    if (configuration.paint_layers.length > 1) {
        const paint = document.createElement('li');
        paint.innerHTML = "Polychrome: 1000 grons";
        paintList.appendChild(paint);
    }
    // Add the paints to the list
    for (let i = 0; i < configuration.paint_layers.length; i++) {
        const paint = document.createElement('li');
        const source = configuration.paint_layers[i];
        const customWrap = /^(data:image\/|https?:\/\/)/i.test(source);
        const wrap = customWrap ? loadCustomWraps().find(wrap => wrap.texture === source) : null;
        const label = customWrap ? (wrap ? wrap.name : "Custom Wrap") : source;
        paint.textContent = label + ": " + configuration.paint_price[i] + " grons";
        if (customWrap) {
            const thumbnail = document.createElement("img");
            thumbnail.src = source;
            thumbnail.alt = "Custom wrap preview";
            thumbnail.className = "saved-wrap-thumbnail";
            paint.prepend(thumbnail);
        }
        paintList.appendChild(paint);
    }

    //-----------------------------------------------------

    //Interior:
    const interiorTitle = document.createElement('h4');
    interiorTitle.innerHTML = "Interior:";

    //Interior list:
    const interiorList = document.createElement('ul');

    const interior = document.createElement('li');
    interior.innerHTML = "Upholstery color: " + configuration.interior + ": " + get_texture(configuration.interior, "Color").price + " grons";
    interiorList.appendChild(interior);

    if (configuration.has_interior_accent && configuration.interior_accent != null) {
        const interiorWood = document.createElement('li');

        let interior_accent_texture_type = get_interior_texture_type(configuration.interior_accent);
        interiorWood.innerHTML = "Accent: " + configuration.interior_accent + ": " + get_texture(configuration.interior_accent, interior_accent_texture_type).interior_price + " grons";
        

        interiorList.appendChild(interiorWood);
    }

    //-----------------------------------------------------

    //Parts:
    const partsTitle = document.createElement('h4');
    partsTitle.innerHTML = "Parts:";

    //Parts list:
    const partsList = document.createElement('ul');

    const engine = document.createElement('li');
    engine.innerHTML = "Engine: " + configuration.engine;

    const wheels = document.createElement('li');
    wheels.innerHTML = "Wheels: " + partMapping.base_wheels[configuration.wheels];

    const seats = document.createElement('li');
    seats.innerHTML = "Seats: " + partMapping.base_seats[configuration.seats];

    const navigation = document.createElement('li');
    navigation.innerHTML = "Navigation: " + configuration.navigation;

    partsList.appendChild(engine);
    partsList.appendChild(wheels);
    partsList.appendChild(seats);
    partsList.appendChild(navigation);

    //-----------------------------------------------------

    //Add all the details to the details div
    details.appendChild(basePrice);
    details.appendChild(paintTitle);
    details.appendChild(paintList);
    details.appendChild(interiorTitle);
    details.appendChild(interiorList);
    details.appendChild(partsTitle);
    details.appendChild(partsList);

    //----------------------------------------------------------------------------------------------------------

    // Add the renderer
    const renderer = document.createElement('div');
    renderer.classList.add('saved-configuration-card-renderer');

    // Get the model from the trinCarModels array
    const model = get_vehicle_model(configuration);

    // Create a renderer using createRenderPanel
    let previewObserver;
    if (model) {
        const placeholder = document.createElement('p');
        placeholder.className = 'garage-preview-placeholder';
        placeholder.textContent = 'Loading vehicle preview…';
        renderer.append(placeholder);
        previewObserver = new IntersectionObserver(([entry]) => {
            if (!renderer.isConnected) { previewObserver.disconnect(); return; }
            if (entry.isIntersecting) {
                if (!renderer.querySelector('.configurator-central-model-render-panel')) {
                    const panel = createRenderPanel(model, configuration.texture_url);
                    // The ID is only needed by the main configurator, not garage previews.
                    panel.removeAttribute('id');
                    renderer.replaceChildren(panel);
                }
            } else if (renderer.firstChild !== placeholder) {
                renderer.replaceChildren(placeholder);
            }
        }, {rootMargin: '100px 0px'});
        previewObserver.observe(renderer);
    } else {
        renderer.textContent = 'Vehicle is not available in the current catalogue.';
    }

    //----------------------------------------------------------------------------------------------------------

    // Add the details and the renderer to the central line
    centralLine.appendChild(details);
    centralLine.appendChild(renderer);

    //##########################################################################################################

    // Add the price line
    const priceLine = document.createElement('div');
    priceLine.classList.add('saved-configuration-card-price');

    // Add the price to the price line
    const price = document.createElement('p');
    price.innerHTML = "Price: " + calculatePrice(configuration) + " grons";

    //----------------------------------------------------------------------------------------------------------

    priceLine.appendChild(price);

    //##########################################################################################################

    // Add the button line
    const buttonLine = document.createElement('div');
    buttonLine.classList.add('saved-configuration-card-button-panel');

    // Add the buttons to the button line:
    // 1. Remove button
    const removeButton = document.createElement('button');
    removeButton.classList.add('saved-configuration-card-button');
    removeButton.innerHTML = "Remove";
    removeButton.addEventListener('click', () => {
        // Remove the configuration from the localStorage
        delete_saved_configuration(configuration);

        // Remove the card from the saved-configurations-container div
        previewObserver?.disconnect();
        cardDiv.remove();
    });

    // 2. Share button
    const shareButton = document.createElement('button');
    shareButton.classList.add('saved-configuration-card-button');
    shareButton.innerHTML = "Download Skin";
    shareButton.addEventListener('click', () => {

        downloadImage(configuration.texture_url);
        
        shareButton.innerHTML = "Downloaded!";
    });

    // 3. Export button
    const exportButton = document.createElement('button');
    exportButton.classList.add('saved-configuration-card-button');
    exportButton.innerHTML = "Export Configuration";
    // Disable button
    //exportButton.disabled = true;
    exportButton.addEventListener('click', () => {
        downloadConfigurationAsJSON(configuration);

        exportButton.innerHTML = "Exported!";
    });

    // Add the buttons to the button line
    const editButton = document.createElement('button');
    editButton.classList.add('saved-configuration-card-button');
    editButton.textContent = 'Edit';
    editButton.disabled = !model;
    editButton.addEventListener('click', () => {
        const params = new URLSearchParams({ model: get_vehicle_id(model) || configuration.model, edit: configuration.id });
        window.location.href = `trin_configurator.html?${params}`;
    });
    buttonLine.appendChild(editButton);
    buttonLine.appendChild(removeButton);
    buttonLine.appendChild(shareButton);
    buttonLine.appendChild(exportButton);

    //##########################################################################################################

    // Add all the lines to the card div
    cardDiv.appendChild(topLine);
    cardDiv.appendChild(centralLine);
    cardDiv.appendChild(priceLine);
    cardDiv.appendChild(buttonLine);

    //##########################################################################################################


    // Return the created configuration card div
    return cardDiv;
}

read_configurations();
