let graph = null;
let visualizer = null;
let hamiltonianCycles = [];
let tspSolution = null;
let manualMode = false;
let selectedNode = null;
let tempEdges = []; // Aristas temporales en construcción manual

document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

function initializeApp() {
    visualizer = new GraphVisualizer('graphCanvas');
    setupEventListeners();
    switchTab('graph');
}

function setupEventListeners() {
    document.querySelectorAll('input[name="genMethod"]').forEach(radio => {
        radio.addEventListener('change', handleMethodChange);
    });
    
    document.getElementById('generateGraph').addEventListener('click', generateGraph);
    document.getElementById('findHamiltonianCycles').addEventListener('click', findHamiltonianCycles);
    document.getElementById('solveTSP').addEventListener('click', solveTSP);
    document.getElementById('reset').addEventListener('click', resetApp);
    
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchTab(e.target.dataset.tab);
        });
    });
    
    document.getElementById('numNodes').addEventListener('input', validateNodeInput);
    
    // Event listeners para el canvas - CLICK y TOUCH
    const canvas = document.getElementById('graphCanvas');
    canvas.addEventListener('click', handleCanvasClick);
    canvas.addEventListener('touchstart', handleCanvasTouch, { passive: false });
    
    // Modal event listeners
    document.getElementById('modalConfirm').addEventListener('click', confirmEdgeWeight);
    document.getElementById('modalCancel').addEventListener('click', cancelEdgeWeight);
    document.getElementById('modalWeightInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') confirmEdgeWeight();
        if (e.key === 'Escape') cancelEdgeWeight();
    });
    
    // Ajustar nodeRadius al cambiar tamaño de ventana
    window.addEventListener('resize', () => {
        if (visualizer && visualizer.graph) {
            visualizer.updateNodeRadius();
            visualizer.draw();
        }
    });
}

function validateNodeInput(e) {
    const value = parseInt(e.target.value);
    if (value < 8) e.target.value = 8;
    if (value > 16) e.target.value = 16;
}

function handleMethodChange(e) {
    const manualInput = document.getElementById('manualInput');
    if (e.target.value === 'manual') {
        manualInput.style.display = 'block';
        manualInput.innerHTML = `
            <h3>Construcción Manual del Grafo</h3>
            <p style="color: #64748b; font-size: 0.9rem; margin: 10px 0;">
                1. Haz clic en "Generar Grafo" para ver los nodos<br>
                2. Haz clic en dos nodos para crear una conexión<br>
                3. Ingresa el peso de la arista<br>
                4. Haz clic en "Finalizar Construcción" cuando termines
            </p>
            <div id="edgesList" style="margin-top: 15px; max-height: 200px; overflow-y: auto;"></div>
        `;
    } else {
        manualInput.style.display = 'none';
    }
}

function generateGraph() {
    const numNodes = parseInt(document.getElementById('numNodes').value);
    const method = document.querySelector('input[name="genMethod"]:checked').value;
    
    if (numNodes < 8 || numNodes > 16) {
        alert('El número de nodos debe estar entre 8 y 16');
        return;
    }
    
    graph = new Graph(numNodes);
    
    if (method === 'random') {
        // Modo aleatorio: generar grafo completo automáticamente
        graph.generateRandom(10, 100);
        visualizer.setGraph(graph);
        visualizer.draw();
        displayMatrix();
        showGraphInfo();
        document.getElementById('findHamiltonianCycles').style.display = 'block';
        document.getElementById('solveTSP').style.display = 'block';
    } else {
        // Modo manual: mostrar nodos vacíos y activar interacción
        manualMode = true;
        tempEdges = [];
        selectedNode = null;
        
        // IMPORTANTE: Asegurar que la pestaña "Grafo" esté visible
        switchTab('graph');
        
        visualizer.setGraph(graph);
        visualizer.draw();
        
        // Mostrar instrucciones y botón para finalizar
        const manualInput = document.getElementById('manualInput');
        manualInput.innerHTML = `
            <h3>Construcción Manual del Grafo</h3>
            <p style="color: var(--success-color); font-weight: 600;">
                ✓ Nodos generados: ${numNodes}
            </p>
            <p style="color: #64748b; font-size: 0.9rem; margin: 10px 0;">
                <strong>👇 Mira el grafo arriba →</strong> Haz clic en dos nodos para crear una conexión.
            </p>
            <div id="selectedNodeInfo" style="padding: 10px; background: var(--bg-color); border-radius: 6px; margin: 10px 0;">
                <strong>Nodo seleccionado:</strong> <span id="selectedNodeText">Ninguno</span>
            </div>
            <div id="edgesList" style="margin: 15px 0; max-height: 250px; overflow-y: auto;"></div>
            <button class="btn btn-success" onclick="finishManualConstruction()" style="margin-top: 10px;">
                Finalizar Construcción
            </button>
        `;
        
        showGraphInfo();
    }
    
    document.getElementById('reset').style.display = 'block';
    hamiltonianCycles = [];
    tspSolution = null;
    document.getElementById('processSteps').innerHTML = '';
    document.getElementById('resultDisplay').innerHTML = '';
}

// Variables para el modal
let pendingEdgeFrom = null;
let pendingEdgeTo = null;
let modalResolve = null;

function handleCanvasClick(e) {
    if (!manualMode || !graph) return;
    
    const canvas = document.getElementById('graphCanvas');
    const rect = canvas.getBoundingClientRect();
    
    // CORREGIR: Calcular coordenadas considerando el scale del canvas
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    
    processNodeSelection(x, y, false); // false = no es touch
}

function handleCanvasTouch(e) {
    if (!manualMode || !graph) return;
    
    e.preventDefault(); // Prevenir scroll y zoom
    
    const canvas = document.getElementById('graphCanvas');
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    
    // CORREGIR: Calcular coordenadas considerando el scroll de la página
    const x = (touch.clientX - rect.left) * (canvas.width / rect.width);
    const y = (touch.clientY - rect.top) * (canvas.height / rect.height);
    
    console.log('Touch en:', touch.clientX, touch.clientY);
    console.log('Rect:', rect.left, rect.top);
    console.log('Coordenadas canvas:', x, y);
    
    processNodeSelection(x, y, true); // true = ES touch, usar área más grande
}

function processNodeSelection(x, y, isTouch = false) {
    // Detectar en qué nodo se hizo click/touch (con área más grande en touch)
    const clickedNode = visualizer.getNodeAtPosition(x, y, isTouch);
    
    // FEEDBACK VISUAL: Mostrar brevemente cuál nodo se tocó
    if (clickedNode !== null && isTouch) {
        // Crear un efecto de "ping" visual
        const canvas = document.getElementById('graphCanvas');
        const ctx = canvas.getContext('2d');
        const pos = visualizer.nodePositions[clickedNode];
        
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 60, 0, 2 * Math.PI);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        setTimeout(() => visualizer.draw(), 100);
    }
    
    if (clickedNode !== null) {
        if (selectedNode === null) {
            // Primer nodo seleccionado
            selectedNode = clickedNode;
            visualizer.highlightNode(clickedNode);
            document.getElementById('selectedNodeText').textContent = `Nodo ${clickedNode}`;
        } else if (selectedNode === clickedNode) {
            // Deseleccionar el mismo nodo
            selectedNode = null;
            visualizer.clearHighlight();
            document.getElementById('selectedNodeText').textContent = 'Ninguno';
        } else {
            // Segundo nodo seleccionado - crear arista
            const node1 = Math.min(selectedNode, clickedNode);
            const node2 = Math.max(selectedNode, clickedNode);
            
            // Verificar si ya existe una arista
            const existingEdge = tempEdges.find(e => e.from === node1 && e.to === node2);
            
            if (existingEdge) {
                alert('Ya existe una conexión entre estos nodos');
                selectedNode = null;
                visualizer.clearHighlight();
                document.getElementById('selectedNodeText').textContent = 'Ninguno';
            } else {
                // DESKTOP: usar prompt() | MÓVIL: usar modal
                const isMobile = window.innerWidth <= 768;
                
                if (isMobile) {
                    // Móvil: Abrir modal profesional
                    openEdgeWeightModal(node1, node2);
                } else {
                    // Desktop: Usar prompt() como antes
                    const weight = prompt(`Ingresa el peso de la arista entre nodo ${node1} y nodo ${node2}:`, '50');
                    
                    if (weight !== null && weight !== '') {
                        const weightNum = parseInt(weight);
                        if (weightNum > 0 && weightNum <= 999) {
                            addEdgeToGraph(node1, node2, weightNum);
                        } else {
                            alert('El peso debe ser un número entre 1 y 999');
                        }
                    }
                    
                    // Limpiar selección
                    selectedNode = null;
                    visualizer.clearHighlight();
                    document.getElementById('selectedNodeText').textContent = 'Ninguno';
                }
            }
        }
    }
}

function addEdgeToGraph(from, to, weight) {
    // Agregar la arista
    tempEdges.push({ from: from, to: to, weight: weight });
    
    // Actualizar la matriz del grafo
    graph.adjacencyMatrix[from][to] = weight;
    graph.adjacencyMatrix[to][from] = weight;
    graph.edges.push({ from: from, to: to, weight: weight });
    
    // Redibujar el grafo
    visualizer.setGraph(graph);
    visualizer.draw();
    
    // Actualizar la lista de aristas
    updateEdgesList();
}

function openEdgeWeightModal(from, to) {
    pendingEdgeFrom = from;
    pendingEdgeTo = to;
    
    const modal = document.getElementById('edgeWeightModal');
    const info = document.getElementById('modalEdgeInfo');
    const input = document.getElementById('modalWeightInput');
    
    info.textContent = `Nodo ${from} ↔ Nodo ${to}`;
    input.value = '50';
    input.select();
    
    modal.style.display = 'flex';
    setTimeout(() => input.focus(), 100);
}

function confirmEdgeWeight() {
    const input = document.getElementById('modalWeightInput');
    const weight = parseInt(input.value);
    
    if (isNaN(weight) || weight < 1 || weight > 999) {
        alert('El peso debe ser un número entre 1 y 999');
        input.select();
        return;
    }
    
    // Agregar la arista usando función compartida
    addEdgeToGraph(pendingEdgeFrom, pendingEdgeTo, weight);
    
    // Cerrar modal y limpiar selección
    closeEdgeWeightModal();
    selectedNode = null;
    visualizer.clearHighlight();
    document.getElementById('selectedNodeText').textContent = 'Ninguno';
}

function cancelEdgeWeight() {
    closeEdgeWeightModal();
    selectedNode = null;
    visualizer.clearHighlight();
    document.getElementById('selectedNodeText').textContent = 'Ninguno';
}

function closeEdgeWeightModal() {
    const modal = document.getElementById('edgeWeightModal');
    modal.style.display = 'none';
    pendingEdgeFrom = null;
    pendingEdgeTo = null;
}

function updateEdgesList() {
    const edgesListDiv = document.getElementById('edgesList');
    if (!edgesListDiv) return;
    
    let html = '<h4 style="margin-bottom: 10px;">Aristas creadas:</h4>';
    
    if (tempEdges.length === 0) {
        html += '<p style="color: #64748b; font-style: italic;">No hay aristas todavía</p>';
    } else {
        html += '<div style="display: flex; flex-direction: column; gap: 8px;">';
        tempEdges.forEach((edge, index) => {
            html += `
                <div style="padding: 8px; background: white; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
                    <span><strong>Nodo ${edge.from} ↔ Nodo ${edge.to}</strong>: Peso ${edge.weight}</span>
                    <button onclick="deleteEdge(${index})" style="background: var(--danger-color); color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer; font-size: 0.85rem;">
                        Eliminar
                    </button>
                </div>
            `;
        });
        html += '</div>';
    }
    
    edgesListDiv.innerHTML = html;
}

function deleteEdge(index) {
    const edge = tempEdges[index];
    
    // Eliminar de la matriz
    graph.adjacencyMatrix[edge.from][edge.to] = Infinity;
    graph.adjacencyMatrix[edge.to][edge.from] = Infinity;
    
    // Eliminar del array de edges del grafo
    graph.edges = graph.edges.filter(e => 
        !(e.from === edge.from && e.to === edge.to)
    );
    
    // Eliminar del array temporal
    tempEdges.splice(index, 1);
    
    // Redibujar
    visualizer.setGraph(graph);
    visualizer.draw();
    updateEdgesList();
}

function finishManualConstruction() {
    if (tempEdges.length === 0) {
        alert('Debes crear al menos una arista antes de finalizar');
        return;
    }
    
    // Verificar si el grafo tiene al menos un ciclo hamiltoniano posible
    // (esto es una verificación básica de conectividad)
    
    manualMode = false;
    selectedNode = null;
    
    // Mostrar la matriz generada
    displayMatrix();
    
    // Mostrar mensaje de éxito
    const manualInput = document.getElementById('manualInput');
    manualInput.innerHTML = `
        <h3>✓ Grafo Construido Exitosamente</h3>
        <p style="color: var(--success-color); font-weight: 600;">
            Total de aristas creadas: ${tempEdges.length}
        </p>
        <p style="color: #64748b; margin-top: 10px;">
            Ahora puedes encontrar los ciclos hamiltonianos y resolver el TSP.
        </p>
    `;
    
    // Habilitar los botones de siguiente paso
    document.getElementById('findHamiltonianCycles').style.display = 'block';
    document.getElementById('solveTSP').style.display = 'block';
    
    // Cambiar a la pestaña de matriz para mostrar el resultado
    switchTab('matrix');
}

function showGraphInfo() {
    document.getElementById('graphInfo').style.display = 'block';
    document.getElementById('infoNodes').textContent = graph.numNodes;
    document.getElementById('infoEdges').textContent = graph.edges.length;
}

function displayMatrix() {
    const container = document.getElementById('matrixDisplay');
    const n = graph.numNodes;
    
    let html = '<table class="display-matrix"><tr><th></th>';
    
    for (let i = 0; i < n; i++) {
        html += `<th>${i}</th>`;
    }
    html += '</tr>';
    
    for (let i = 0; i < n; i++) {
        html += `<tr><th>${i}</th>`;
        for (let j = 0; j < n; j++) {
            const value = graph.adjacencyMatrix[i][j];
            const displayValue = value === Infinity ? '∞' : value;
            const cellClass = i === j ? 'diagonal' : '';
            html += `<td class="${cellClass}">${displayValue}</td>`;
        }
        html += '</tr>';
    }
    html += '</table>';
    
    container.innerHTML = html;
}

function findHamiltonianCycles() {
    if (!graph) {
        alert('Primero debe generar un grafo');
        return;
    }
    
    showLoading(true);
    
    setTimeout(() => {
        try {
            const finder = new HamiltonianCycleFinder(graph);
            hamiltonianCycles = finder.findAllCycles();
            
            console.log(`Ciclos encontrados: ${hamiltonianCycles.length}`);
            
            if (hamiltonianCycles.length === 0) {
                alert('No se encontraron ciclos hamiltonianos en este grafo. Por favor, asegúrate de que el grafo tenga suficientes conexiones.');
                showLoading(false);
                return;
            }
            
            displayHamiltonianCycles();
            showLoading(false);
            switchTab('process');
        } catch (error) {
            console.error('Error al buscar ciclos hamiltonianos:', error);
            alert('Ocurrió un error al buscar los ciclos hamiltonianos. Por favor, revise la consola para más detalles.');
            showLoading(false);
        }
    }, 100);
}

function displayHamiltonianCycles() {
    const container = document.getElementById('processSteps');
    
    let html = '<div class="step">';
    html += '<h3>Paso 1: Búsqueda de Ciclos Hamiltonianos</h3>';
    html += `<p><strong>Total de ciclos hamiltonianos encontrados:</strong> ${hamiltonianCycles.length}</p>`;
    html += '<p>Un ciclo hamiltoniano es un camino que visita cada nodo exactamente una vez y regresa al punto de partida.</p>';
    html += '<p><strong>Método usado:</strong> Búsqueda exhaustiva de todos los ciclos posibles</p>';
    html += '<p><strong>Proceso del algoritmo:</strong></p>';
    html += '<ul style="margin-left: 20px; line-height: 1.8;">';
    html += '<li>Se fija el nodo 0 como punto de partida para evitar duplicados por rotación</li>';
    html += '<li>Se generan todas las permutaciones de los nodos restantes</li>';
    html += '<li>Para cada permutación, se verifica que exista una arista válida entre nodos consecutivos</li>';
    html += '<li>Se verifica que exista una arista de retorno al nodo inicial</li>';
    html += '<li>Se eliminan ciclos duplicados (un ciclo y su inverso se consideran iguales)</li>';
    html += '</ul>';
    html += '</div>';
    
    html += '<div class="step">';
    html += '<h3>Paso 2: Lista Detallada de Ciclos Hamiltonianos Encontrados</h3>';
    
    if (hamiltonianCycles.length === 0) {
        html += '<p style="color: var(--danger-color);">No se encontraron ciclos hamiltonianos en este grafo.</p>';
        html += '<p>Esto puede ocurrir si el grafo no tiene suficientes conexiones entre sus nodos.</p>';
    } else {
        const displayLimit = Math.min(50, hamiltonianCycles.length);
        
        for (let i = 0; i < displayLimit; i++) {
            const cycle = hamiltonianCycles[i];
            const distance = graph.calculateCycleDistance(cycle);
            
            html += `<div class="cycle-item">
                <strong>Ciclo ${i + 1}:</strong> ${cycle.join(' → ')} → ${cycle[0]} 
                | <strong>Distancia total:</strong> ${distance}
            </div>`;
        }
        
        if (hamiltonianCycles.length > 50) {
            html += `<p style="margin-top: 15px; color: #64748b;">
                <em>Mostrando ${displayLimit} de ${hamiltonianCycles.length} ciclos encontrados. 
                Todos los ciclos fueron evaluados para encontrar el óptimo.</em>
            </p>`;
        }
    }
    
    html += '</div>';
    container.innerHTML = html;
}

function solveTSP() {
    if (!graph) {
        alert('Primero debe generar un grafo');
        return;
    }
    
    if (hamiltonianCycles.length === 0) {
        alert('Primero debe encontrar los ciclos hamiltonianos');
        return;
    }
    
    showLoading(true);
    
    setTimeout(() => {
        try {
            const cyclesWithDistances = hamiltonianCycles.map(cycle => ({
                cycle: cycle,
                distance: graph.calculateCycleDistance(cycle)
            }));
            
            cyclesWithDistances.sort((a, b) => a.distance - b.distance);
            
            tspSolution = {
                cycle: cyclesWithDistances[0].cycle,
                distance: cyclesWithDistances[0].distance,
                totalCycles: hamiltonianCycles.length,
                allSolutions: cyclesWithDistances
            };
            
            displayTSPProcess(cyclesWithDistances);
            displayTSPResult(cyclesWithDistances);
            visualizer.drawHighlightedPath(tspSolution.cycle);
            switchTab('result');
            
            showLoading(false);
        } catch (error) {
            console.error('Error al resolver TSP:', error);
            alert('Ocurrió un error al resolver el TSP. Por favor, revise la consola para más detalles.');
            showLoading(false);
        }
    }, 100);
}

function displayTSPProcess(allSolutions) {
    const container = document.getElementById('processSteps');
    
    let html = container.innerHTML;
    
    html += '<div class="step">';
    html += '<h3>Paso 3: Traslado a Representación Matricial</h3>';
    html += '<p>Cada ciclo hamiltoniano identificado se representa utilizando la matriz de adyacencia del grafo.</p>';
    html += '<p>Para cada ciclo, se suman los pesos de las aristas que conectan los nodos consecutivos, incluyendo la arista de retorno al nodo inicial.</p>';
    html += '</div>';
    
    html += '<div class="step">';
    html += '<h3>Paso 4: Aplicación del Algoritmo de Fuerza Bruta</h3>';
    html += '<p>Se evalúa exhaustivamente la distancia total de cada uno de los ciclos hamiltonianos para identificar el óptimo.</p>';
    html += `<p><strong>Total de ciclos evaluados:</strong> ${allSolutions.length}</p>`;
    html += '<p><strong>Proceso de evaluación:</strong></p>';
    html += '<ul style="margin-left: 20px; line-height: 1.8;">';
    html += '<li>Para cada ciclo, se calcula la suma de pesos de todas las aristas</li>';
    html += '<li>Se incluye el peso de la arista de retorno al nodo inicial</li>';
    html += '<li>Se comparan todas las distancias calculadas</li>';
    html += '<li>Se selecciona el ciclo con la distancia mínima como solución óptima</li>';
    html += '</ul>';
    html += '</div>';
    
    html += '<div class="step">';
    html += '<h3>Paso 5: Resultados de la Evaluación</h3>';
    
    const top10 = allSolutions.slice(0, Math.min(10, allSolutions.length));
    const worst5 = allSolutions.length > 15 ? allSolutions.slice(-5) : [];
    
    html += '<h4 style="color: var(--success-color); margin: 15px 0;">⭐ Top 10 Mejores Ciclos:</h4>';
    top10.forEach((sol, idx) => {
        const isOptimal = idx === 0;
        html += `<div class="cycle-item ${isOptimal ? 'optimal' : ''}">
            <strong>${isOptimal ? '🏆 ' : ''}Posición ${idx + 1}:</strong> 
            ${sol.cycle.join(' → ')} → ${sol.cycle[0]} 
            | <strong>Distancia:</strong> ${sol.distance}
            ${isOptimal ? ' <strong>(CICLO ÓPTIMO - SOLUCIÓN TSP)</strong>' : ''}
        </div>`;
    });
    
    if (worst5.length > 0) {
        html += '<p style="margin: 15px 0; color: #64748b;">...</p>';
        html += '<h4 style="color: var(--danger-color); margin: 15px 0;">5 Peores Ciclos (Mayor Distancia):</h4>';
        worst5.forEach((sol, idx) => {
            const actualIdx = allSolutions.length - 5 + idx;
            html += `<div class="cycle-item">
                <strong>Posición ${actualIdx + 1}:</strong> 
                ${sol.cycle.join(' → ')} → ${sol.cycle[0]} 
                | <strong>Distancia:</strong> ${sol.distance}
            </div>`;
        });
    }
    
    html += '</div>';
    container.innerHTML = html;
}

function displayTSPResult(allSolutions) {
    const container = document.getElementById('resultDisplay');
    
    let html = '<div class="result-card">';
    html += '<h2>🏆 Solución Óptima Encontrada</h2>';
    html += `<div class="result-value">${tspSolution.distance}</div>`;
    html += '<p style="font-size: 1.1rem;">Distancia Total Mínima</p>';
    html += `<div class="result-path">
        Ruta Óptima: ${tspSolution.cycle.join(' → ')} → ${tspSolution.cycle[0]}
    </div>`;
    html += '</div>';
    
    const worstDistance = allSolutions[allSolutions.length - 1].distance;
    const avgDistance = allSolutions.reduce((sum, sol) => sum + sol.distance, 0) / allSolutions.length;
    const improvement = ((worstDistance - tspSolution.distance) / worstDistance * 100).toFixed(2);
    
    html += '<div class="result-stats">';
    html += `<div class="stat-card">
        <h4>Ciclos Evaluados</h4>
        <p>${tspSolution.totalCycles}</p>
    </div>`;
    html += `<div class="stat-card">
        <h4>Distancia Promedio</h4>
        <p>${avgDistance.toFixed(2)}</p>
    </div>`;
    html += `<div class="stat-card">
        <h4>Peor Distancia</h4>
        <p>${worstDistance}</p>
    </div>`;
    html += `<div class="stat-card">
        <h4>Mejora vs Peor</h4>
        <p>${improvement}%</p>
    </div>`;
    html += '</div>';

    html += '<div style="margin-top: 30px; padding: 20px; background-color: var(--bg-color); border-radius: 8px;">';
    html += '<h3 style="color: var(--primary-color); margin-bottom: 15px;">Análisis del Resultado</h3>';
    html += `<p><strong>Algoritmo utilizado:</strong> Fuerza Bruta (Evaluación exhaustiva)</p>`;
    html += `<p><strong>Complejidad computacional:</strong> O(n!) donde n = ${graph.numNodes} nodos</p>`;
    html += `<p><strong>Total de permutaciones evaluadas:</strong> ${tspSolution.totalCycles} ciclos hamiltonianos</p>`;
    html += `<p><strong>Garantía de optimalidad:</strong> Sí. El algoritmo de fuerza bruta garantiza encontrar la solución óptima global al evaluar todos los ciclos posibles.</p>`;
    html += `<p><strong>Verificación:</strong> El ciclo seleccionado tiene la distancia mínima entre todos los ${tspSolution.totalCycles} ciclos hamiltonianos identificados.</p>`;
    html += '</div>';
    
    container.innerHTML = html;
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.tab === tabName) {
            btn.classList.add('active');
        }
    });
    
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    document.getElementById(tabName).classList.add('active');
}

function showLoading(show) {
    document.getElementById('loading').style.display = show ? 'flex' : 'none';
}

function resetApp() {
    if (!confirm('¿Está seguro de que desea reiniciar? Se perderán todos los datos actuales.')) {
        return;
    }
    
    graph = null;
    hamiltonianCycles = [];
    tspSolution = null;
    manualMode = false;
    selectedNode = null;
    tempEdges = [];
    
    if (visualizer) {
        visualizer.clear();
    }
    
    document.getElementById('matrixDisplay').innerHTML = '';
    document.getElementById('processSteps').innerHTML = '';
    document.getElementById('resultDisplay').innerHTML = '';
    
    document.getElementById('manualInput').style.display = 'none';
    document.getElementById('graphInfo').style.display = 'none';
    document.getElementById('findHamiltonianCycles').style.display = 'none';
    document.getElementById('solveTSP').style.display = 'none';
    document.getElementById('reset').style.display = 'none';
    
    document.getElementById('numNodes').value = 8;
    document.querySelector('input[name="genMethod"][value="random"]').checked = true;
    
    switchTab('graph');
}