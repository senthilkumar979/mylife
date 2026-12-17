import { requireNativeModule } from "expo-modules-core";

export interface SecretstreamResult {
  headerBase64: string;
  ciphertextBase64: string;
}

export interface FileEncryptResult {
  headerBase64: string;
  chunkCount: number;
  bytesWritten: number;
}

export interface FileDecryptResult {
  chunkCount: number;
  bytesWritten: number;
}

interface MylifeSodiumNativeModule {
  getVersion(): Promise<string>;
  generateSaltBase64(): Promise<string>;
  deriveKeyArgon2id(password: string, saltBase64: string, opsLimit: number, memLimit: number): Promise<string>;
  encryptSecretstream(keyBase64: string, plaintextBase64: string, aadBase64: string): Promise<SecretstreamResult>;
  decryptSecretstream(keyBase64: string, headerBase64: string, ciphertextBase64: string, aadBase64: string): Promise<string>;
  encryptFileSecretstream(
    keyBase64: string,
    inputPath: string,
    outputPath: string,
    aadBase64: string,
    chunkSize: number
  ): Promise<FileEncryptResult>;
  decryptFileSecretstream(
    keyBase64: string,
    inputPath: string,
    outputPath: string,
    aadBase64: string
  ): Promise<FileDecryptResult>;
}

export default requireNativeModule<MylifeSodiumNativeModule>("MylifeSodium");
