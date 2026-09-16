import { expect } from "chai";
import { network } from "hardhat";

describe("CertificateRegistry", function () {
  async function deployCertificateRegistry() {
    const { ethers } = await network.create();

    const [owner, unauthorizedUser] = await ethers.getSigners();

    const CertificateRegistry =
      await ethers.getContractFactory("CertificateRegistry");

    const registry = await CertificateRegistry.deploy(owner.address);

    await registry.waitForDeployment();

    return {
      ethers,
      registry,
      owner,
      unauthorizedUser,
    };
  }

  describe("Deployment", function () {
    it("should set the correct owner", async function () {
      const { registry, owner } = await deployCertificateRegistry();

      expect(await registry.owner()).to.equal(owner.address);
    });
  });

  describe("Certificate Registration", function () {
    it("should register a certificate successfully", async function () {
      const { registry, owner, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-001";

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("original certificate")
      );

      await expect(
        registry.registerCertificate(
          certificateId,
          certificateHash
        )
      )
        .to.emit(registry, "CertificateRegistered")
        .withArgs(
          certificateId,
          certificateHash,
          owner.address,
          (value: bigint) => value > 0n
        );

      const result = await registry.verifyCertificate(
        certificateId,
        certificateHash
      );

      expect(result[0]).to.equal(true);
      expect(result[1]).to.equal(true);
      expect(result[2]).to.equal(false);
      expect(result[3]).to.equal(owner.address);
      expect(result[4]).to.be.greaterThan(0n);
    });

    it("should reject an empty certificate ID", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await expect(
        registry.registerCertificate(
          "",
          certificateHash
        )
      ).to.be.revertedWith(
        "Certificate ID required"
      );
    });

    it("should reject an empty certificate hash", async function () {
      const { registry } =
        await deployCertificateRegistry();

      const zeroHash =
        "0x" + "00".repeat(32);

      await expect(
        registry.registerCertificate(
          "CERT-2026-002",
          zeroHash
        )
      ).to.be.revertedWith(
        "Certificate hash required"
      );
    });

    it("should reject duplicate certificate IDs", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-003";

      const firstHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await registry.registerCertificate(
        certificateId,
        firstHash
      );

      const secondHash = ethers.sha256(
        ethers.toUtf8Bytes("different certificate")
      );

      await expect(
        registry.registerCertificate(
          certificateId,
          secondHash
        )
      ).to.be.revertedWith(
        "Certificate already registered"
      );
    });

    it("should reject registration by an unauthorized account", async function () {
      const {
        registry,
        unauthorizedUser,
        ethers,
      } = await deployCertificateRegistry();

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await expect(
        registry
          .connect(unauthorizedUser)
          .registerCertificate(
            "CERT-2026-004",
            certificateHash
          )
      ).to.be.revertedWithCustomError(
        registry,
        "OwnableUnauthorizedAccount"
      );
    });
  });

  describe("Certificate Verification", function () {
    it("should identify a valid certificate", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-005";

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("original certificate")
      );

      await registry.registerCertificate(
        certificateId,
        certificateHash
      );

      const result = await registry.verifyCertificate(
        certificateId,
        certificateHash
      );

      expect(result[0]).to.equal(true);
      expect(result[1]).to.equal(true);
      expect(result[2]).to.equal(false);
    });

    it("should detect a tampered certificate", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-006";

      const originalHash = ethers.sha256(
        ethers.toUtf8Bytes("original certificate")
      );

      const tamperedHash = ethers.sha256(
        ethers.toUtf8Bytes("tampered certificate")
      );

      await registry.registerCertificate(
        certificateId,
        originalHash
      );

      const result = await registry.verifyCertificate(
        certificateId,
        tamperedHash
      );

      expect(result[0]).to.equal(true);
      expect(result[1]).to.equal(false);
      expect(result[2]).to.equal(false);
    });

    it("should report a certificate as not found", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      const result =
        await registry.verifyCertificate(
          "CERT-DOES-NOT-EXIST",
          certificateHash
        );

      expect(result[0]).to.equal(false);
      expect(result[1]).to.equal(false);
    });
  });

  describe("Certificate Revocation", function () {
    it("should revoke a registered certificate", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-007";

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await registry.registerCertificate(
        certificateId,
        certificateHash
      );

      await expect(
        registry.revokeCertificate(certificateId)
      ).to.emit(
        registry,
        "CertificateRevoked"
      );

      const result =
        await registry.verifyCertificate(
          certificateId,
          certificateHash
        );

      expect(result[0]).to.equal(true);
      expect(result[1]).to.equal(true);
      expect(result[2]).to.equal(true);
    });

    it("should reject revocation by an unauthorized account", async function () {
      const {
        registry,
        unauthorizedUser,
        ethers,
      } = await deployCertificateRegistry();

      const certificateId = "CERT-2026-008";

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await registry.registerCertificate(
        certificateId,
        certificateHash
      );

      await expect(
        registry
          .connect(unauthorizedUser)
          .revokeCertificate(certificateId)
      ).to.be.revertedWithCustomError(
        registry,
        "OwnableUnauthorizedAccount"
      );
    });

    it("should reject revocation of a certificate that does not exist", async function () {
      const { registry } =
        await deployCertificateRegistry();

      await expect(
        registry.revokeCertificate(
          "CERT-DOES-NOT-EXIST"
        )
      ).to.be.revertedWith(
        "Certificate not found"
      );
    });

    it("should reject revoking an already revoked certificate", async function () {
      const { registry, ethers } =
        await deployCertificateRegistry();

      const certificateId = "CERT-2026-009";

      const certificateHash = ethers.sha256(
        ethers.toUtf8Bytes("certificate")
      );

      await registry.registerCertificate(
        certificateId,
        certificateHash
      );

      await registry.revokeCertificate(
        certificateId
      );

      await expect(
        registry.revokeCertificate(
          certificateId
        )
      ).to.be.revertedWith(
        "Certificate already revoked"
      );
    });
  });
});