// Código do nó "Endereços do RH" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Endereços pra conferir no verificador antes de mandar: o do RH que a busca achou sem confirmar (se teve)
// e os óbvios (rh@, recrutamento@, vagas@), no máximo 3. Um item por endereço.
const { candidatos } = $('Monta e-mail').first().json.email;
return candidatos.map((email) => ({ json: { email }, pairedItem: { item: 0 } }));
