// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract CertificateRegistry is Ownable {
    struct Certificate {
        bytes32 certificateHash;
        address issuer;
        uint256 registeredAt;
        bool revoked;
    }

    mapping(string => Certificate) private certificates;

    event CertificateRegistered(
        string indexed certificateId,
        bytes32 indexed certificateHash,
        address indexed issuer,
        uint256 registeredAt
    );

    event CertificateRevoked(
        string indexed certificateId,
        address indexed issuer,
        uint256 revokedAt
    );

    constructor(address initialOwner) Ownable(initialOwner) {}

    function registerCertificate(
        string calldata certificateId,
        bytes32 certificateHash
    ) external onlyOwner {
        require(bytes(certificateId).length > 0, "Certificate ID required");
        require(certificateHash != bytes32(0), "Certificate hash required");
        require(
            certificates[certificateId].registeredAt == 0,
            "Certificate already registered"
        );

        certificates[certificateId] = Certificate({
            certificateHash: certificateHash,
            issuer: msg.sender,
            registeredAt: block.timestamp,
            revoked: false
        });

        emit CertificateRegistered(
            certificateId,
            certificateHash,
            msg.sender,
            block.timestamp
        );
    }

    function verifyCertificate(
        string calldata certificateId,
        bytes32 certificateHash
    )
        external
        view
        returns (
            bool exists,
            bool hashMatches,
            bool revoked,
            address issuer,
            uint256 registeredAt
        )
    {
        Certificate memory certificate = certificates[certificateId];

        exists = certificate.registeredAt != 0;
        hashMatches = exists && certificate.certificateHash == certificateHash;
        revoked = certificate.revoked;
        issuer = certificate.issuer;
        registeredAt = certificate.registeredAt;
    }

    function revokeCertificate(
        string calldata certificateId
    ) external onlyOwner {
        require(
            certificates[certificateId].registeredAt != 0,
            "Certificate not found"
        );

        require(
            !certificates[certificateId].revoked,
            "Certificate already revoked"
        );

        certificates[certificateId].revoked = true;

        emit CertificateRevoked(
            certificateId,
            msg.sender,
            block.timestamp
        );
    }
}