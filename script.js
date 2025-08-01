document.addEventListener('DOMContentLoaded', () => {
    const subnetCountInput = document.getElementById('subnetCountInput');
    const hostInputsContainer = document.getElementById('hostInputsContainer');
    const calculateBtn = document.getElementById('calculateBtn');
    const resultsContainer = document.getElementById('resultsContainer');
    const errorContainer = document.getElementById('errorContainer');
    const mainNetworkInput = document.getElementById('mainNetworkInput');

    const ipToLong = (ip) => {
        return ip.split('.').reduce((acc, octet) => (acc << 8) | parseInt(octet, 10), 0) >>> 0;
    };

    const longToIp = (long) => {
        return [(long >>> 24), (long >>> 16) & 255, (long >>> 8) & 255, long & 255].join('.');
    };

    const generateHostInputs = () => {
        const count = parseInt(subnetCountInput.value) || 0;
        hostInputsContainer.innerHTML = '';
        for (let i = 1; i <= count; i++) {
            const div = document.createElement('div');
            div.className = 'input-group';
            div.innerHTML = `
                <label for="hosts_subred_${i}">Hosts para Subred #${i}:</label>
                <input type="number" id="hosts_subred_${i}" class="host-input" min="1" placeholder="Ej: 58">
            `;
            hostInputsContainer.appendChild(div);
        }
    };

    const showError = (message) => {
        errorContainer.textContent = message;
        errorContainer.style.display = 'block';
        resultsContainer.innerHTML = '';
    };

    const calculateVLSM = () => {
        errorContainer.style.display = 'none';
        resultsContainer.innerHTML = '';

        const mainNetworkParts = mainNetworkInput.value.split('/');
        if (mainNetworkParts.length !== 2) {
            showError("Formato de red principal invalido :O Use CIDR (Ej: 192.168.0.0/24). ");
            return;
        }
        
        const baseIp = mainNetworkParts[0];
        const initialCidr = parseInt(mainNetworkParts[1]);

        if (isNaN(initialCidr) || initialCidr < 0 || initialCidr > 32) {
            showError("Prefijo CIDR invalido. Debe ser un number betweeon 0 y 32.");
            return;
        }
        
        const baseIpLong = ipToLong(baseIp);
        const initialMaskLong = (-1 << (32 - initialCidr)) >>> 0;

        const calculatedNetworkLong = (baseIpLong & initialMaskLong) >>> 0;
        if (calculatedNetworkLong !== baseIpLong) {
            const correctNetworkAddress = longToIp(calculatedNetworkLong);
            showError(`La IP ${baseIp} no es una direccion de red para /${initialCidr}. La direccion de red correcta es ${correctNetworkAddress}.`);
            return;
        }

        const mainBroadcastLong = (baseIpLong | ~initialMaskLong) >>> 0;


        const hostInputs = document.querySelectorAll('.host-input');
        let subnets = [];
        hostInputs.forEach((input, index) => {
            const requiredHosts = parseInt(input.value);
            if (!isNaN(requiredHosts) && requiredHosts > 0) {
                subnets.push({
                    originalIndex: index + 1,
                    requiredHosts: requiredHosts
                });
            }
        });

        if (subnets.length === 0) {
            showError("Please, introduce los hosts necesarios para al menos una subred");
            return;
        }

        subnets.sort((a, b) => b.requiredHosts - a.requiredHosts);

        let currentIpLong = baseIpLong;
        const results = [];

        for (const subnet of subnets) {
            let hostBits = 0;
            let requiredIps = subnet.requiredHosts <= 1 ? 2 : subnet.requiredHosts;
            while ((Math.pow(2, hostBits) - 2) < requiredIps) {
                hostBits++;
            }
            if(hostBits > 30) {
                showError(`El requisito de hosts para la subred #${subnet.originalIndex} (${subnet.requiredHosts} hosts) es demasiado grande para ser manejado en IPv4`);
                return;
            }

            const newCidr = 32 - hostBits;
            const subnetMaskLong = (-1 << (32 - newCidr)) >>> 0;
            const blockSize = Math.pow(2, hostBits);

            if (currentIpLong + blockSize > mainBroadcastLong + 1 || currentIpLong < baseIpLong) {
                showError(`No hay suficiente espacio de direcciones en la red principal para la Subred #${subnet.originalIndex} (requiere ${subnet.requiredHosts} hosts)`);
                return;
            }

            const networkAddress = longToIp(currentIpLong);
            const broadcastAddressLong = currentIpLong + blockSize - 1;
            const broadcastAddress = longToIp(broadcastAddressLong);
            
            let firstUsableIp, lastUsableIp;
            if (newCidr >= 31) {
                firstUsableIp = "N/A";
                lastUsableIp = "N/A";
            } else {
                firstUsableIp = longToIp(currentIpLong + 1);
                lastUsableIp = longToIp(broadcastAddressLong - 1);
            }
            
            results.push({
                ...subnet,
                networkAddress,
                newCidr,
                subnetMask: longToIp(subnetMaskLong),
                broadcastAddress,
                firstUsableIp,
                lastUsableIp
            });

            currentIpLong += blockSize;
        }
        
        results.sort((a,b) => a.originalIndex - b.originalIndex);
        
        results.forEach(res => {
            const resultCard = document.createElement('div');
            resultCard.className = 'result-card';
            resultCard.innerHTML = `
                <h3>Subred #${res.originalIndex} (Req: ${res.requiredHosts} Hosts)</h3>
                <p><strong>Dirección de Red:</strong> ${res.networkAddress}/${res.newCidr}</p>
                <p><strong>Máscara de Subred:</strong> ${res.subnetMask}</p>
                <p><strong>Dirección de Broadcast:</strong> ${res.broadcastAddress}</p>
                <p><strong>Rango de IP Útiles:</strong> ${res.firstUsableIp} - ${res.lastUsableIp}</p>
            `;
            resultsContainer.appendChild(resultCard);
        });
    };
    
    subnetCountInput.addEventListener('input', generateHostInputs);
    calculateBtn.addEventListener('click', calculateVLSM);

    generateHostInputs();
});