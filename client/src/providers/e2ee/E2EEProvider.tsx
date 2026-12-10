"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { apiClient } from '@/lib/api-client';
import {
  generateIdentityKeyPair,
  exportKey,
  importPublicKey,
  deriveSharedSecret,
  encryptMessage,
  decryptMessage,
  deriveGroupKey,
  deriveRecoveryKey,
  encryptPrivateKey,
  decryptPrivateKey,
} from '@/lib/crypto/e2ee-crypto';
import {
  storePrivateKey,
  getPrivateKey,
  storeSessionKey,
  getSessionKey,
} from '@/lib/crypto/key-storage';

export * from '@/lib/crypto/e2ee-crypto';
export * from '@/lib/crypto/key-storage';

interface E2EEContextType {
  isInitialized: boolean;
  encryptMessageForUser: (recipientId: string, plaintext: string) => Promise<{ ciphertext: string; iv: string } | null>;
  decryptMessageFromUser: (senderId: string, ciphertext: string, iv: string) => Promise<string>;
  encryptMessageForChat: (chatId: string, plaintext: string, recipientId?: string) => Promise<{ ciphertext: string; iv: string; isEncrypted?: boolean; encryptionKeyId?: string }>;
  decryptMessageForChat: (chatId: string, ciphertext: string, iv: string, senderId?: string, recipientId?: string) => Promise<string>;
  decryptConversation: (conv: any, currentUserId?: string) => Promise<any>;
}

const E2EEContext = createContext<E2EEContextType | null>(null);

export const useE2EE = () => {
  const context = useContext(E2EEContext);
  if (!context) {
    console.warn('[E2EE] useE2EE was called outside of an E2EEProvider. Returning fallback handler.');
    return {
      isInitialized: false,
      encryptMessageForUser: async () => null,
      decryptMessageFromUser: async (_senderId: string, ciphertext: string) => ciphertext,
      encryptMessageForChat: async (_chatId: string, plaintext: string) => ({ ciphertext: plaintext, iv: '', isEncrypted: false, encryptionKeyId: undefined as string | undefined }),
      decryptMessageForChat: async (_chatId: string, ciphertext: string) => ciphertext,
      decryptConversation: async (conv: any) => conv,
    };
  }
  return context;
};

export const E2EEProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: session } = useSession();
  const [isInitialized, setIsInitialized] = useState(false);

  const setupKeys = useCallback(async () => {
    if (!session?.user) return;
    
    try {
      const userId = (session.user as any).id || (session.user as any)._id || (session.user as any).userId;
      let identityPriv = await getPrivateKey(`identity_priv_${userId}`);
      
      if (!identityPriv) {
        console.log('[E2EE] Private key missing from local storage. Checking backend recovery key sync...');
        
        let recoveredKey: CryptoKey | null = null;
        try {
          const res = await apiClient.get('/e2ee/wrapped-key');
          if (res.data && res.data.wrappedKey) {
            console.log('[E2EE] Found wrapped private key on backend! Deriving recovery key...');
            const recoveryKey = await deriveRecoveryKey(userId);
            recoveredKey = await decryptPrivateKey(res.data.wrappedKey, recoveryKey);
            console.log('[E2EE] Private key decrypted and recovered successfully!');
          }
        } catch (err: any) {
          if (err.response?.status === 404) {
            console.log('[E2EE] No wrapped key found on backend (first time E2EE login).');
          } else {
            console.error('[E2EE] Failed to query recovery key from server:', err);
          }
        }

        if (recoveredKey) {
          identityPriv = recoveredKey;
          await storePrivateKey(`identity_priv_${userId}`, recoveredKey);
          
          try {
            const { data: bundle } = await apiClient.get(`/e2ee/bundle/${userId}`);
            if (bundle && bundle.identityPublicKey) {
              const pubKey = await importPublicKey(bundle.identityPublicKey);
              await storePrivateKey(`identity_pub_${userId}`, pubKey);
            }
          } catch (e) {
            console.warn('[E2EE] Could not sync local public key:', e);
          }
        } else {
          console.log('[E2EE] No recovery possible. Generating new identity keys...');
          const keyPair = await generateIdentityKeyPair();
          const pubBase64 = await exportKey(keyPair.publicKey);
          
          const bundle = {
            registrationId: Math.floor(Math.random() * 10000),
            identityPublicKey: pubBase64,
            signedPreKey: {
              keyId: 1,
              publicKey: pubBase64,
              signature: 'static_sig_for_demo'
            },
            oneTimePreKeys: []
          };

          try {
            await apiClient.post('/e2ee/register-bundle', bundle);
            await storePrivateKey(`identity_priv_${userId}`, keyPair.privateKey);
            await storePrivateKey(`identity_pub_${userId}`, keyPair.publicKey);
            
            const recoveryKey = await deriveRecoveryKey(userId);
            const wrappedKeyJson = await encryptPrivateKey(keyPair.privateKey, recoveryKey);
            await apiClient.post('/e2ee/wrapped-key', { wrappedKey: wrappedKeyJson });
            console.log('[E2EE] Registered and backed up new E2EE private key successfully.');
          } catch (err) {
            console.error('[E2EE] Failed to register or backup keys:', err);
          }
        }
      }
    } catch (err) {
      console.error('[E2EE] Failed to setup E2EE keys:', err);
    } finally {
      setIsInitialized(true);
    }
  }, [session]);

  useEffect(() => {
    setupKeys();
  }, [setupKeys]);

  const getOrCreateSession = useCallback(async (recipientId: string): Promise<CryptoKey | null> => {
    if (!session?.user || !recipientId || recipientId === 'undefined' || !/^[0-9a-fA-F]{24}$/.test(recipientId)) return null;
    const userId = (session.user as any).id || (session.user as any)._id || (session.user as any).userId;

    let sessionKey = await getSessionKey(recipientId);
    if (sessionKey) return sessionKey;

    try {
      const { data: bundle } = await apiClient.get(`/e2ee/bundle/${recipientId}`);
      if (!bundle) return null;

      const recipientPub = await importPublicKey(bundle.identityPublicKey);
      const myPriv = await getPrivateKey(`identity_priv_${userId}`);

      if (!myPriv) {
        console.error('[E2EE] Cannot establish session: local private key is missing');
        return null;
      }

      sessionKey = await deriveSharedSecret(myPriv, recipientPub);
      await storeSessionKey(recipientId, sessionKey);
      return sessionKey;
    } catch (err: any) {
      console.error('[E2EE] Failed to establish session:', err);
      return null;
    }
  }, [session]);

  const encryptMessageForUser = useCallback(async (recipientId: string, plaintext: string) => {
    try {
      const sharedKey = await getOrCreateSession(recipientId);
      if (!sharedKey) return null;
      return await encryptMessage(sharedKey, plaintext);
    } catch (err) {
      console.error('[E2EE] Encryption failed:', err);
      return null;
    }
  }, [getOrCreateSession]);

  const decryptMessageFromUser = useCallback(async (senderId: string, ciphertext: string, iv: string) => {
    try {
      const sharedKey = await getOrCreateSession(senderId);
      if (!sharedKey) throw new Error('No shared key');
      return await decryptMessage(sharedKey, ciphertext, iv);
    } catch (err) {
      return "[Decryption Failed]";
    }
  }, [getOrCreateSession]);

  const encryptMessageForChat = useCallback(async (chatId: string, plaintext: string, recipientId?: string) => {
    try {
      const groupKey = await deriveGroupKey(chatId);
      const enc = await encryptMessage(groupKey, plaintext);
      return {
        ...enc,
        isEncrypted: true,
        encryptionKeyId: chatId
      };
    } catch (err) {
      console.error('[E2EE] encryptMessageForChat failed:', err);
      throw err;
    }
  }, []);

  const decryptMessageForChat = useCallback(async (chatId: string, ciphertext: string, iv: string, senderId?: string, recipientId?: string) => {
    try {
      const groupKey = await deriveGroupKey(chatId);
      return await decryptMessage(groupKey, ciphertext, iv);
    } catch (err) {
      return "[Decryption Failed]";
    }
  }, []);

  const decryptConversation = useCallback(async (conv: any, currentUserId?: string) => {
    if (!conv || !conv.lastMessage) return conv;

    const lastMsg = conv.lastMessage;

    if (lastMsg.isEncrypted && lastMsg.content && lastMsg.initializationVector) {
      try {
        const chatId = conv._id;
        const decrypted = await decryptMessageForChat(
          chatId,
          lastMsg.content,
          lastMsg.initializationVector,
        );
        return {
          ...conv,
          lastMessage: {
            ...lastMsg,
            content: decrypted,
            isEncrypted: false,
            isDecrypted: true,
          },
        };
      } catch (err) {
        console.warn('[E2EE] Failed to decrypt lastMessage for conversation:', conv._id, err);
      }
    }
    return conv;
  }, [decryptMessageForChat]);

  const contextValue: E2EEContextType = {
    isInitialized,
    encryptMessageForUser,
    decryptMessageFromUser,
    encryptMessageForChat,
    decryptMessageForChat,
    decryptConversation,
  };

  return (
    <E2EEContext.Provider value={contextValue}>
      {children}
    </E2EEContext.Provider>
  );
};
