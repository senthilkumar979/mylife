import MylifeSodiumModule from "./MylifeSodiumModule";

export const OPSLIMIT_INTERACTIVE = 2;
export const MEMLIMIT_INTERACTIVE = 67_108_864;

export async function getSodiumVersion(): Promise<string> {
  return MylifeSodiumModule.getVersion();
}

export async function generateSaltBase64(): Promise<string> {
  return MylifeSodiumModule.generateSaltBase64();
}

export async function deriveKeyArgon2id(
  password: string,
  saltBase64: string,
  opsLimit: number = OPSLIMIT_INTERACTIVE,
  memLimit: number = MEMLIMIT_INTERACTIVE
): Promise<string> {
  return MylifeSodiumModule.deriveKeyArgon2id(password, saltBase64, opsLimit, memLimit);
}

export async function encryptSecretstream(
  keyBase64: string,
  plaintextBase64: string,
  aadBase64: string
): Promise<{ headerBase64: string; ciphertextBase64: string }> {
  return MylifeSodiumModule.encryptSecretstream(keyBase64, plaintextBase64, aadBase64);
}

export async function decryptSecretstream(
  keyBase64: string,
  headerBase64: string,
  ciphertextBase64: string,
  aadBase64: string
): Promise<string> {
  return MylifeSodiumModule.decryptSecretstream(keyBase64, headerBase64, ciphertextBase64, aadBase64);
}

export async function encryptFileSecretstream(
  keyBase64: string,
  inputPath: string,
  outputPath: string,
  aadBase64: string,
  chunkSize = 262_144
): Promise<{ headerBase64: string; chunkCount: number; bytesWritten: number }> {
  return MylifeSodiumModule.encryptFileSecretstream(keyBase64, inputPath, outputPath, aadBase64, chunkSize);
}

export async function decryptFileSecretstream(
  keyBase64: string,
  inputPath: string,
  outputPath: string,
  aadBase64: string
): Promise<{ chunkCount: number; bytesWritten: number }> {
  return MylifeSodiumModule.decryptFileSecretstream(keyBase64, inputPath, outputPath, aadBase64);
}

export async function prependBytesToFile(prefixBase64: string, inputPath: string, outputPath: string): Promise<void> {
  return MylifeSodiumModule.prependBytesToFile(prefixBase64, inputPath, outputPath);
}
export async function extractBackupPayload(inputPath: string, databasePath: string): Promise<string> {
  return MylifeSodiumModule.extractBackupPayload(inputPath, databasePath);
}
export async function packBackupContainer(headerBase64: string, encryptedPayloadPath: string, outputPath: string): Promise<void> {
  return MylifeSodiumModule.packBackupContainer(headerBase64, encryptedPayloadPath, outputPath);
}
export async function unpackBackupContainer(containerPath: string, encryptedPayloadPath: string): Promise<string> {
  return MylifeSodiumModule.unpackBackupContainer(containerPath, encryptedPayloadPath);
}

export async function sha256File(inputPath: string): Promise<{ sizeBytes: number; sha256: string }> {
  return MylifeSodiumModule.sha256File(inputPath);
}
export async function packBackupPayloadV3(
  manifestBase64: string,
  databasePath: string,
  attachmentsJson: string,
  outputPath: string
): Promise<void> {
  return MylifeSodiumModule.packBackupPayloadV3(manifestBase64, databasePath, attachmentsJson, outputPath);
}
export async function extractBackupPayloadV3(
  inputPath: string,
  databasePath: string,
  attachmentsDirectory: string
): Promise<string> {
  return MylifeSodiumModule.extractBackupPayloadV3(inputPath, databasePath, attachmentsDirectory);
}
